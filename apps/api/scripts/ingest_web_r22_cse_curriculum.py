from __future__ import annotations

from pathlib import Path

from app.config import settings
from app.db import get_connection
from app.ingestion import ingest_pdf_document
from app.retrieval import retrieve_and_answer
from app.seed import _build_pdf_bytes, ensure_seeded


def main() -> None:
    ensure_seeded()

    pdf_bytes = _build_pdf_bytes(
        "MRECW / JNTUH R22 B.Tech CSE IV Year",
        "4-1 & 4-2 Course Structure (Web-Compiled)",
        [
            [
                "## 1. IV Year I Semester (4-1) Subjects - R22 B.Tech CSE",
                "Clause 4.1.1: The 4-1 semester (IV Year I Semester) subjects under R22 B.Tech CSE carry 20 total credits (15 Lecture, 0 Tutorial, 10 Practical hours per week).",
                "Clause 4.1.2: 4-1 Theory and Lab subjects: CS701PC Cryptography and Network Security (3 credits); CS702PC Compiler Design (3 credits); Professional Elective - IV (3 credits); Professional Elective - V (3 credits); Open Elective - II (3 credits); CS703PC Cryptography and Network Security Lab (1 credit); CS704PC Compiler Design Lab (1 credit); CS705PC Project Stage - I (3 credits).",
                "Clause 4.1.3: Under R22 regulations, Continuous Internal Evaluation (CIE) carries 40 marks and Semester End Examination (SEE) carries 60 marks for theory subjects.",
            ],
            [
                "## 2. IV Year II Semester (4-2) Subjects - R22 B.Tech CSE",
                "Clause 4.2.1: The 4-2 semester (IV Year II Semester) subjects under R22 B.Tech CSE carry 20 total credits (9 Lecture, 0 Tutorial, 22 Practical hours per week).",
                "Clause 4.2.2: 4-2 subjects and course structure: (1) CS801PC Organizational Behavior (3 credits, 40 CIE / 60 SEE); (2) Professional Elective - VI (3 credits, 40 CIE / 60 SEE); (3) Open Elective - III (3 credits, 40 CIE / 60 SEE); (4) CS802PC Project Stage - II including Seminar (11 credits, 40 CIE / 60 SEE).",
                "Clause 4.2.3: Common Professional Elective - VI (PE-VI) subjects offered in R22 CSE include Cloud Security, Human-Computer Interaction, Software Process and Project Management, and Robotic Process Automation (exact elective offerings and codes vary by academic year on the official MRECW portal).",
                "Clause 4.2.4: Open Elective - III (OE-III) subjects are selected from the interdisciplinary open elective pool offered across departments. Students must verify final elective registrations via the MRECW department academic calendar.",
            ],
            [
                "## 3. R22 B.Tech CSE Curriculum Overview & Graduation Limits",
                "Clause 4.3.1: Key Professional Core subjects across R22 B.Tech CSE include Data Structures and Algorithms, Operating Systems, Database Management Systems (DBMS), Design and Analysis of Algorithms (DAA), Software Engineering, Computer Networks, Web Programming and Full Stack Development, and Machine Learning.",
                "Clause 4.3.2: Mandatory non-credit audit courses include Environmental Science, Constitution of India, and Intellectual Property Rights (IPR). Passing mandatory non-credit courses is compulsory for degree award.",
                "Clause 4.3.3: Under R22, a regular B.Tech student must secure 160 credits across a minimum of 4 academic years (8 semesters) and a maximum of 8 academic years (16 semesters), maintaining an overall CGPA >= 5.0.",
            ],
        ],
    )

    out_pdf = settings.data_dir / "MRECW_R22_CSE_IV_Year_Curriculum.pdf"
    out_pdf.parent.mkdir(parents=True, exist_ok=True)
    out_pdf.write_bytes(pdf_bytes)

    # Remove any prior copy with the same title so refreshed PDF text/layout replaces it cleanly
    with get_connection() as conn:
        old_rows = conn.execute(
            "SELECT id FROM documents WHERE institution_id = ? AND title = ?",
            ("inst-mrecw-demo", "R22 B.Tech CSE IV Year (4-1 & 4-2) Course Structure"),
        ).fetchall()
        for r in old_rows:
            conn.execute("DELETE FROM document_chunks_fts WHERE document_id = ?", (r["id"],))
            conn.execute("DELETE FROM documents WHERE id = ?", (r["id"],))

    doc = ingest_pdf_document(
            institution_id="inst-mrecw-demo",
            title="R22 B.Tech CSE IV Year (4-1 & 4-2) Course Structure",
            programme="B.Tech",
            regulation_code="R22",
            admission_batch="ALL",
            doc_type="syllabus",
            version_label="R22-Web-Compiled-2026",
            pdf_bytes=pdf_bytes,
            uploaded_by="user-mrecw-admin",
            initial_status="published",
            review_notes="Compiled from public web references (MRECW / JNTUH R22 CSE 4-1 and 4-2 structure) and published locally.",
        )
    print("Ingested & published:", doc["id"], doc["title"], doc["page_count"], "pages,", doc["chunk_count"], "chunks")

    res = retrieve_and_answer(
        institution_id="inst-mrecw-demo",
        question="4-2 subjects",
        programme="B.Tech",
        regulation_code="R22",
        admission_batch="2023-2027",
    )
    print("Query '4-2 subjects' verdict:", res["verdict"])
    print("Citations:", len(res["citations"]))
    for c in res["citations"]:
        print(f" - p.{c['page_number']} {c['clause_ref']}: {c['quote']}")


if __name__ == "__main__":
    main()
