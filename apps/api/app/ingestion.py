from __future__ import annotations

import hashlib
import json
import math
import re
from pathlib import Path
from typing import Any

import pymupdf

from .config import settings
from .db import get_connection, log_audit, new_id, utc_now

EMBEDDING_DIM = 192

CLAUSE_PATTERN = re.compile(
    r"(?im)^(?:clause|section|rule|regulation|article)?\s*(\d+(?:\.\d+){0,3})[\s:\.\-]+(.+)$"
)

TOPIC_KEYWORDS: list[tuple[str, tuple[str, ...]]] = [
    ("attendance", ("attendance", "condonation", "detention", "shortage", "absent", "medical")),
    ("credits_backlogs", ("credit", "backlog", "supplementary", "registered credits", "earned credits", "arrear")),
    ("promotion", ("promotion", "promoted", "next year", "detained", "ii year", "iii year", "iv year")),
    ("sgpa_cgpa", ("sgpa", "cgpa", "grade point", "letter grade", "grading", "pass mark", "cie", "see")),
    ("graduation", ("graduation", "award of degree", "degree", "honours", "minor", "160 credits", "pass class")),
    ("examination", ("examination", "malpractice", "revaluation", "script", "mercy", "hall ticket")),
]


def compute_sha256(data: bytes) -> str:
    return hashlib.sha256(data).hexdigest()


def compute_embedding(text: str, dim: int = EMBEDDING_DIM) -> list[float]:
    """Deterministic lightweight hashed token + char-trigram dense embedding for zero-dependency hybrid retrieval."""
    vec = [0.0] * dim
    tokens = re.findall(r"[a-z0-9]+(?:\.[0-9]+)?", text.lower())
    if not tokens:
        return vec

    for tok in tokens:
        h = int(hashlib.blake2b(tok.encode("utf-8"), digest_size=8).hexdigest(), 16)
        idx = h % dim
        sign = 1.0 if ((h >> 8) & 1) == 0 else -1.0
        vec[idx] += sign * 1.5
        if len(tok) >= 4:
            for i in range(len(tok) - 2):
                tri = tok[i : i + 3]
                th = int(hashlib.blake2b(tri.encode("utf-8"), digest_size=8).hexdigest(), 16)
                t_idx = th % dim
                t_sign = 1.0 if ((th >> 8) & 1) == 0 else -1.0
                vec[t_idx] += t_sign * 0.4

    norm = math.sqrt(sum(v * v for v in vec))
    if norm > 0:
        vec = [round(v / norm, 6) for v in vec]
    return vec


def infer_topic(text: str) -> str:
    lower = text.lower()
    best_topic = "general"
    best_hits = 0
    for topic, kws in TOPIC_KEYWORDS:
        hits = sum(1 for kw in kws if kw in lower)
        if hits > best_hits:
            best_hits = hits
            best_topic = topic
    return best_topic


def chunk_page_text(raw_text: str) -> list[dict[str, Any]]:
    """Split a PDF page into clause- and paragraph-aware chunks preserving exact substring provenance."""
    lines = [ln.rstrip() for ln in raw_text.splitlines()]
    blocks: list[dict[str, Any]] = []
    current_lines: list[str] = []
    current_clause: str | None = None

    def flush_block() -> None:
        nonlocal current_lines
        joined = " ".join(line.strip() for line in current_lines if line.strip()).strip()
        if len(joined) >= 24:
            blocks.append(
                {
                    "clause_ref": current_clause,
                    "topic": infer_topic(joined),
                    "content": joined,
                }
            )
        current_lines = []

    for line in lines:
        stripped = line.strip()
        if not stripped:
            if sum(len(x) for x in current_lines) > 280:
                flush_block()
            continue

        m = CLAUSE_PATTERN.match(stripped)
        if m and sum(len(x) for x in current_lines) > 40:
            flush_block()
            current_clause = f"Clause {m.group(1)}"
            current_lines.append(stripped)
            continue

        if m and current_clause is None:
            current_clause = f"Clause {m.group(1)}"

        current_lines.append(stripped)
        if sum(len(x) for x in current_lines) >= 650:
            flush_block()

    flush_block()
    if not blocks and raw_text.strip():
        blocks.append(
            {
                "clause_ref": current_clause,
                "topic": infer_topic(raw_text),
                "content": " ".join(raw_text.split()),
            }
        )
    return blocks


def extract_pdf_pages(pdf_bytes: bytes) -> list[dict[str, Any]]:
    doc = pymupdf.open(stream=pdf_bytes, filetype="pdf")
    pages: list[dict[str, Any]] = []
    try:
        for idx, page in enumerate(doc, start=1):
            text = page.get_text("text") or ""
            has_tables = "|" in text or "\t" in text or bool(
                re.search(r"\b\d+\s+to\s+\d+|\bgrade\s+point\b", text.lower())
            )
            pages.append(
                {
                    "page_number": idx,
                    "raw_text": text.strip(),
                    "char_count": len(text.strip()),
                    "has_tables": has_tables,
                }
            )
    finally:
        doc.close()
    return pages


def ingest_pdf_document(
    *,
    institution_id: str,
    title: str,
    programme: str,
    regulation_code: str,
    admission_batch: str,
    doc_type: str,
    version_label: str,
    pdf_bytes: bytes,
    uploaded_by: str | None,
    initial_status: str = "in_review",
    review_notes: str | None = None,
) -> dict[str, Any]:
    checksum = compute_sha256(pdf_bytes)
    doc_id = new_id()
    inst_dir = settings.pdf_storage_dir / institution_id
    inst_dir.mkdir(parents=True, exist_ok=True)
    storage_file = inst_dir / f"{doc_id}.pdf"

    pages = extract_pdf_pages(pdf_bytes)
    if not pages:
        raise ValueError("Uploaded PDF has zero extractable pages")

    with get_connection() as conn:
        dup = conn.execute(
            "SELECT id, title, status FROM documents WHERE institution_id = ? AND checksum_sha256 = ?",
            (institution_id, checksum),
        ).fetchone()
        if dup is not None:
            raise ValueError(
                f"Duplicate PDF checksum detected: matches '{dup['title']}' (status: {dup['status']})"
            )

        storage_file.write_bytes(pdf_bytes)
        now = utc_now()
        approved_at = now if initial_status in ("approved", "published") else None
        published_at = now if initial_status == "published" else None
        approved_by = uploaded_by if initial_status in ("approved", "published") else None

        conn.execute(
            """
            INSERT INTO documents (
                id, institution_id, title, programme, regulation_code, admission_batch,
                doc_type, storage_path, checksum_sha256, page_count, chunk_count,
                status, version_label, uploaded_by, reviewed_by, approved_by,
                approved_at, published_at, review_notes, created_at, updated_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                doc_id,
                institution_id,
                title,
                programme,
                regulation_code,
                admission_batch,
                doc_type,
                str(storage_file),
                checksum,
                len(pages),
                initial_status,
                version_label,
                uploaded_by,
                uploaded_by if initial_status != "uploaded" else None,
                approved_by,
                approved_at,
                published_at,
                review_notes,
                now,
                now,
            ),
        )

        total_chunks = 0
        for p in pages:
            conn.execute(
                """
                INSERT INTO document_pages (id, document_id, page_number, raw_text, char_count, has_tables)
                VALUES (?, ?, ?, ?, ?, ?)
                """,
                (
                    new_id(),
                    doc_id,
                    p["page_number"],
                    p["raw_text"],
                    p["char_count"],
                    1 if p["has_tables"] else 0,
                ),
            )
            page_chunks = chunk_page_text(p["raw_text"])
            for c_idx, ch in enumerate(page_chunks, start=1):
                chunk_id = new_id()
                emb = compute_embedding(ch["content"])
                conn.execute(
                    """
                    INSERT INTO document_chunks (
                        id, document_id, institution_id, page_number, chunk_index,
                        clause_ref, topic, content, embedding_json, created_at
                    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                    """,
                    (
                        chunk_id,
                        doc_id,
                        institution_id,
                        p["page_number"],
                        c_idx,
                        ch["clause_ref"],
                        ch["topic"],
                        ch["content"],
                        json.dumps(emb),
                        now,
                    ),
                )
                conn.execute(
                    """
                    INSERT INTO document_chunks_fts (
                        chunk_id, document_id, institution_id, clause_ref, topic, content
                    ) VALUES (?, ?, ?, ?, ?, ?)
                    """,
                    (
                        chunk_id,
                        doc_id,
                        institution_id,
                        ch["clause_ref"] or "",
                        ch["topic"] or "",
                        ch["content"],
                    ),
                )
                total_chunks += 1

        conn.execute(
            "UPDATE documents SET chunk_count = ? WHERE id = ?",
            (total_chunks, doc_id),
        )

        log_audit(
            conn,
            institution_id=institution_id,
            actor_id=uploaded_by,
            actor_role="admin" if uploaded_by else "system",
            action="document.ingested",
            resource_type="document",
            resource_id=doc_id,
            details={
                "title": title,
                "checksum_sha256": checksum,
                "page_count": len(pages),
                "chunk_count": total_chunks,
                "initial_status": initial_status,
            },
        )

        row = conn.execute("SELECT * FROM documents WHERE id = ?", (doc_id,)).fetchone()
        return dict(row)


def render_pdf_page_png(storage_path: str, page_number: int, zoom: float = 1.6) -> bytes:
    path = Path(storage_path)
    if not path.exists():
        raise FileNotFoundError("Stored PDF binary not found")
    doc = pymupdf.open(str(path))
    try:
        if page_number < 1 or page_number > len(doc):
            raise IndexError(f"Page {page_number} out of range (1..{len(doc)})")
        page = doc[page_number - 1]
        pix = page.get_pixmap(matrix=pymupdf.Matrix(zoom, zoom), alpha=False)
        return pix.tobytes("png")
    finally:
        doc.close()
