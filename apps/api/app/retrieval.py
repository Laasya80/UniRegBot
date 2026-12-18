from __future__ import annotations

import json
import math
import re
from typing import Any

from .db import get_connection
from .ingestion import compute_embedding, infer_topic
from .models import CitationItem

STOPWORDS = {
    "a", "an", "the", "is", "are", "was", "were", "be", "been", "being",
    "what", "which", "who", "whom", "whose", "where", "when", "why", "how",
    "for", "of", "in", "on", "to", "from", "by", "with", "about", "as", "per",
    "and", "or", "not", "if", "can", "could", "should", "would", "do",
    "does", "did", "i", "my", "me", "we", "our", "you", "your", "it",
    "this", "that", "these", "those", "tell", "explain", "please", "need",
    "much", "many", "rule", "rules", "policy", "regulation", "regulations",
    "under", "into", "between", "within", "required", "require", "requires",
}


def _tokenize(text: str) -> list[str]:
    return [
        t for t in re.findall(r"[a-z0-9]+(?:[\.\-][a-z0-9]+)*", text.lower())
        if len(t) >= 2 and t not in STOPWORDS
    ]


def _cosine_similarity(a: list[float], b: list[float]) -> float:
    if not a or not b or len(a) != len(b):
        return 0.0
    dot = sum(x * y for x, y in zip(a, b))
    na = math.sqrt(sum(x * x for x in a))
    nb = math.sqrt(sum(y * y for y in b))
    if na == 0 or nb == 0:
        return 0.0
    return dot / (na * nb)


def _extract_verbatim_quote(chunk_content: str, page_raw_text: str, query_tokens: list[str]) -> str:
    """Pick the highest-signal verbatim excerpt from chunk_content and verify substring presence in page_raw_text."""
    normalized_chunk = re.sub(r"\s+", " ", chunk_content).strip()
    # Split only on sentence-ending periods (not decimal points like 75.00%) or newlines
    sentences = re.split(r"(?<!\d)\.(?!\d)\s+", normalized_chunk)
    scored: list[tuple[int, int, str]] = []
    qset = set(query_tokens)
    for idx, sent in enumerate(sentences):
        cleaned = sent.strip()
        if len(cleaned) < 18:
            continue
        stoks = set(re.findall(r"[a-z0-9]+(?:\.[0-9]+)?", cleaned.lower()))
        overlap = len(qset & stoks)
        scored.append((overlap, -idx, cleaned))

    scored.sort(reverse=True)
    chosen_parts: list[str] = []
    for _, _, part in scored[:2]:
        if part not in chosen_parts:
            chosen_parts.append(part)

    quote = ". ".join(chosen_parts).strip() if chosen_parts else normalized_chunk[:300].strip()
    if len(quote) > 380:
        quote = quote[:377].rsplit(" ", 1)[0] + "..."

    normalized_page = re.sub(r"\s+", " ", page_raw_text)
    primary = chosen_parts[0] if chosen_parts else normalized_chunk[:120]
    normalized_primary = re.sub(r"\s+", " ", primary).strip()
    if normalized_primary and normalized_primary not in normalized_page:
        return normalized_chunk[:300]
    return quote


def _check_pending_draft_match(
    *,
    institution_id: str,
    programme: str,
    regulation_code: str,
    admission_batch: str,
    query_tokens: list[str],
) -> str | None:
    if not query_tokens:
        return None
    with get_connection() as conn:
        rows = conn.execute(
            """
            SELECT d.title, d.status, dc.content
            FROM document_chunks dc
            JOIN documents d ON d.id = dc.document_id
            WHERE d.institution_id = ?
              AND d.status IN ('uploaded', 'extracted', 'in_review', 'approved')
              AND (d.programme = ? OR d.programme = 'ALL')
              AND (d.regulation_code = ? OR d.regulation_code = 'ALL')
              AND (d.admission_batch = ? OR d.admission_batch = 'ALL')
            """,
            (institution_id, programme, regulation_code, admission_batch),
        ).fetchall()

    qset = set(query_tokens)
    for row in rows:
        ctoks = set(_tokenize(row["content"]))
        if len(qset & ctoks) >= max(2, min(3, len(qset))):
            return (
                f"An unapproved document ('{row['title']}', status: {row['status']}) "
                "appears related to this topic, but unapproved documents are excluded from answers until published by an administrator."
            )
    return None


def retrieve_and_answer(
    *,
    institution_id: str,
    question: str,
    programme: str,
    regulation_code: str,
    admission_batch: str,
    top_k: int = 4,
) -> dict[str, Any]:
    query_tokens = _tokenize(question)
    inferred_topic = infer_topic(question)
    query_emb = compute_embedding(question)

    with get_connection() as conn:
        # 1. Strict applicability & publication gate BEFORE ranking
        published_docs = conn.execute(
            """
            SELECT id, title, programme, regulation_code, admission_batch
            FROM documents
            WHERE institution_id = ?
              AND status = 'published'
              AND (programme = ? OR programme = 'ALL')
              AND (regulation_code = ? OR regulation_code = 'ALL')
              AND (admission_batch = ? OR admission_batch = 'ALL')
            """,
            (institution_id, programme, regulation_code, admission_batch),
        ).fetchall()

        if not published_docs:
            pending_notice = _check_pending_draft_match(
                institution_id=institution_id,
                programme=programme,
                regulation_code=regulation_code,
                admission_batch=admission_batch,
                query_tokens=query_tokens,
            )
            return {
                "verdict": "abstained",
                "answer": (
                    f"Unavailable: No approved and published regulation documents cover "
                    f"{programme} / {regulation_code} / {admission_batch} for your institution."
                ),
                "abstention_reason": "No published source documents match the selected institution and cohort scope.",
                "next_step": "Verify your programme, regulation, and batch filters, or ask your institution administrator to approve and publish the relevant regulation PDF.",
                "pending_draft_notice": pending_notice,
                "citations": [],
            }

        doc_ids = [r["id"] for r in published_docs]
        placeholders = ",".join("?" for _ in doc_ids)

        # FTS5 lexical candidates
        fts_ranks: dict[str, int] = {}
        if query_tokens:
            fts_expr = " OR ".join(f'"{tok}"' for tok in query_tokens[:10])
            try:
                fts_rows = conn.execute(
                    f"""
                    SELECT chunk_id
                    FROM document_chunks_fts
                    WHERE institution_id = ?
                      AND document_id IN ({placeholders})
                      AND document_chunks_fts MATCH ?
                    ORDER BY bm25(document_chunks_fts)
                    LIMIT 25
                    """,
                    (institution_id, *doc_ids, fts_expr),
                ).fetchall()
                for rank, r in enumerate(fts_rows, start=1):
                    fts_ranks[r["chunk_id"]] = rank
            except Exception:
                fts_ranks = {}

        # Load applicable chunks + page raw text for exact provenance validation
        chunk_rows = conn.execute(
            f"""
            SELECT dc.id, dc.document_id, dc.page_number, dc.clause_ref, dc.topic,
                   dc.content, dc.embedding_json,
                   d.title AS document_title, d.programme, d.regulation_code, d.admission_batch,
                   dp.raw_text AS page_raw_text
            FROM document_chunks dc
            JOIN documents d ON d.id = dc.document_id
            JOIN document_pages dp ON dp.document_id = dc.document_id AND dp.page_number = dc.page_number
            WHERE dc.institution_id = ?
              AND dc.document_id IN ({placeholders})
            """,
            (institution_id, *doc_ids),
        ).fetchall()

    # Dense similarity + RRF + exact lexical overlap scoring
    qset = set(query_tokens)
    dense_scored: list[tuple[float, str]] = []
    chunk_map: dict[str, dict[str, Any]] = {}
    for r in chunk_rows:
        item = dict(r)
        emb = json.loads(item["embedding_json"])
        cos = _cosine_similarity(query_emb, emb)
        item["cosine"] = cos
        chunk_map[item["id"]] = item
        dense_scored.append((cos, item["id"]))

    dense_scored.sort(reverse=True)
    dense_ranks = {cid: rank for rank, (_, cid) in enumerate(dense_scored[:25], start=1)}

    candidates: list[dict[str, Any]] = []
    # Strip scope-echo tokens (e.g., "r22", "r20", "b.tech") when measuring topical evidence overlap
    topical_qtokens = [t for t in query_tokens if t not in {regulation_code.lower(), programme.lower()}]
    eff_qset = set(topical_qtokens) if topical_qtokens else qset

    # Corpus-level document frequency for IDF-weighted coverage & abstention gating
    total_chunks = max(1, len(chunk_map))
    chunk_token_sets: dict[str, set[str]] = {}
    token_df: dict[str, int] = {t: 0 for t in eff_qset}
    for cid, item in chunk_map.items():
        ctoks = set(_tokenize(item["content"]))
        chunk_token_sets[cid] = ctoks
        for t in eff_qset:
            if t in ctoks:
                token_df[t] += 1

    unseen_weight = math.log(total_chunks + 1.0) + 1.4
    token_weights: dict[str, float] = {
        t: (unseen_weight if token_df[t] == 0 else math.log((total_chunks + 1.0) / (token_df[t] + 1.0)) + 1.0)
        for t in eff_qset
    }
    total_query_weight = max(1e-6, sum(token_weights.values()))
    corpus_covered_weight = sum(w for t, w in token_weights.items() if token_df[t] > 0)
    corpus_idf_coverage = corpus_covered_weight / total_query_weight

    for cid, item in chunk_map.items():
        ctoks = chunk_token_sets[cid]
        matched = eff_qset & ctoks
        overlap_count = len(matched)
        overlap_ratio = overlap_count / max(1, len(eff_qset))
        chunk_idf_cov = sum(token_weights[t] for t in matched) / total_query_weight
        rrf = 0.0
        if cid in fts_ranks:
            rrf += 1.0 / (40 + fts_ranks[cid])
        if cid in dense_ranks:
            rrf += 1.0 / (40 + dense_ranks[cid])
        topic_bonus = 0.12 if inferred_topic != "general" and item["topic"] == inferred_topic else 0.0
        combined = round(
            rrf * 10.0 + chunk_idf_cov * 0.70 + overlap_ratio * 0.30 + max(0.0, item["cosine"]) * 0.25 + topic_bonus,
            4,
        )

        item["overlap_count"] = overlap_count
        item["overlap_ratio"] = overlap_ratio
        item["chunk_idf_cov"] = chunk_idf_cov
        item["combined_score"] = combined
        candidates.append(item)

    candidates.sort(key=lambda x: x["combined_score"], reverse=True)
    min_overlap = 2 if len(eff_qset) >= 2 else 1
    eligible_candidates = [
        c for c in candidates
        if c["overlap_count"] >= min_overlap and c["overlap_ratio"] >= 0.30
    ]
    top_candidates = eligible_candidates[:top_k]

    # Validation & Abstention Gate:
    # Abstain if no chunk meets overlap floor OR if high-specificity query terms are absent from the published corpus
    if not top_candidates or corpus_idf_coverage < 0.55:
        pending_notice = _check_pending_draft_match(
            institution_id=institution_id,
            programme=programme,
            regulation_code=regulation_code,
            admission_batch=admission_batch,
            query_tokens=query_tokens,
        )
        return {
            "verdict": "abstained",
            "answer": (
                "Unavailable: The approved regulation documents for this scope do not contain "
                "sufficient verified evidence to answer that question safely."
            ),
            "abstention_reason": (
                "Retrieved chunks did not meet the citation-grounding threshold for the asked terms."
            ),
            "next_step": (
                "Rephrase with specific academic terms (e.g., attendance, condonation, promotion credits, SGPA, graduation), "
                "verify your regulation filter, or consult your department exam cell."
            ),
            "pending_draft_notice": pending_notice,
            "citations": [],
        }

    citations: list[CitationItem] = []
    answer_bullets: list[str] = []
    seen_pages: set[tuple[str, int]] = set()

    for cand in top_candidates:
        key = (cand["document_id"], cand["page_number"], cand["clause_ref"])
        if key in seen_pages and len(citations) >= 3:
            continue
        seen_pages.add(key)

        quote = _extract_verbatim_quote(cand["content"], cand["page_raw_text"], query_tokens)
        # Strict validation: confirm the quote's words exist in the source page text
        normalized_page = re.sub(r"\s+", " ", cand["page_raw_text"]).lower()
        quote_probe = re.sub(r"\s+", " ", quote.replace("...", "")).strip().lower()[:60]
        is_valid = bool(quote_probe) and quote_probe in normalized_page
        if not is_valid:
            continue

        clause_label = cand["clause_ref"] or f"Page {cand['page_number']}"
        citations.append(
            CitationItem(
                document_id=cand["document_id"],
                document_title=cand["document_title"],
                regulation_code=cand["regulation_code"],
                programme=cand["programme"],
                admission_batch=cand["admission_batch"],
                page_number=cand["page_number"],
                clause_ref=cand["clause_ref"],
                topic=cand["topic"],
                quote=quote,
                score=cand["combined_score"],
                validated=True,
            )
        )
        answer_bullets.append(
            f"- [{cand['document_title']} · p.{cand['page_number']} · {clause_label}] \"{quote}\""
        )

    if not citations:
        return {
            "verdict": "abstained",
            "answer": "Unavailable: Candidate passages failed verbatim page-provenance validation.",
            "abstention_reason": "Citation validation gate blocked unverified text.",
            "next_step": "Inspect the source PDF directly or ask an administrator to re-extract the document.",
            "pending_draft_notice": None,
            "citations": [],
        }

    answer_text = (
        f"Source-backed answer for {programme} ({regulation_code}, {admission_batch}):\n\n"
        + "\n".join(answer_bullets)
    )
    return {
        "verdict": "grounded",
        "answer": answer_text,
        "abstention_reason": None,
        "next_step": "Click any citation badge to inspect the exact PDF page and verify full context.",
        "pending_draft_notice": None,
        "citations": [c.model_dump() for c in citations],
    }


def compare_regulations(
    *,
    institution_id: str,
    topic: str,
    programme: str,
    left_regulation: str,
    right_regulation: str,
) -> dict[str, Any]:
    left = retrieve_and_answer(
        institution_id=institution_id,
        question=topic,
        programme=programme,
        regulation_code=left_regulation,
        admission_batch="ALL",
        top_k=3,
    )
    right = retrieve_and_answer(
        institution_id=institution_id,
        question=topic,
        programme=programme,
        regulation_code=right_regulation,
        admission_batch="ALL",
        top_k=3,
    )
    return {
        "topic": topic,
        "programme": programme,
        "left": {"regulation_code": left_regulation, **left},
        "right": {"regulation_code": right_regulation, **right},
    }
