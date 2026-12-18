from __future__ import annotations

from app.config import settings
from app.db import get_connection
from app.ingestion import ingest_pdf_document
from app.retrieval import retrieve_and_answer
from app.seed import _build_pdf_bytes, ensure_seeded


def main() -> None:
    ensure_seeded()

    pdf_bytes = _build_pdf_bytes(
        "MRECW / JNTUH R22 B.Tech CSE All Years",
        "1-1 through 4-2 Course Structure & Syllabus",
        [
            [
                "## 1. I Year I Semester (1-1) Syllabus & Subjects - R22 B.Tech CSE",
                "Clause 1.1.1: The 1-1 semester (I Year I Semester) R22 B.Tech CSE syllabus and subjects carry 20 total credits: MA101BS Matrices and Calculus (4), CH102BS Engineering Chemistry (4), CS103ES Programming for Problem Solving (3), EE104ES Basic Electrical Engineering (2), ME105ES Computer Aided Engineering Graphics (3).",
                "Clause 1.1.2: 1-1 Labs and Induction: CS106ES Elements of CSE (1), CH107BS Engineering Chemistry Lab (1), CS108ES Programming for Problem Solving Lab (1), EE109ES Basic Electrical Engineering Lab (1), plus Induction Program.",
            ],
            [
                "## 2. I Year II Semester (1-2) Syllabus & Subjects - R22 B.Tech CSE",
                "Clause 1.2.1: The 1-2 semester (I Year II Semester) R22 B.Tech CSE syllabus and subjects carry 20 total credits: MA201BS Ordinary Differential Equations and Vector Calculus (4), PH202BS Applied Physics (4), ME203ES Engineering Workshop (2.5), EN204HS English for Skill Enhancement (2), EC205ES Electronic Devices and Circuits (2).",
                "Clause 1.2.2: 1-2 Labs and Mandatory Course: CS206ES Python Programming Lab (2), PH207BS Applied Physics Lab (1.5), EN208HS English Language and Communication Skills Lab (1), CS209ES IT Workshop (1), and *MC210 Environmental Science (0 credits, mandatory).",
            ],
            [
                "## 3. II Year I Semester (2-1) Syllabus & Subjects - R22 B.Tech CSE",
                "Clause 2.1.1: The 2-1 semester (II Year I Semester) R22 B.Tech CSE syllabus and subjects carry 20 total credits: CS301PC Digital Electronics (3), CS302PC Data Structures (3), CS303PC Computer Oriented Statistical Methods (4), CS304PC Computer Organization and Architecture (3), CS305PC Object Oriented Programming through Java (3).",
                "Clause 2.1.2: 2-1 Labs and Skill Course: CS306PC Data Structures Lab (1.5), CS307PC OOP through Java Lab (1.5), CS308PC Gender Sensitization Lab (0, mandatory), and Skill Development Course in Data Visualization using R / Power BI (1).",
            ],
            [
                "## 4. II Year II Semester (2-2) Syllabus & Subjects - R22 B.Tech CSE",
                "Clause 2.2.1: The 2-2 semester (II Year II Semester) R22 B.Tech CSE syllabus and subjects carry 20 total credits: CS401PC Discrete Mathematics (3), SM402MS Business Economics & Financial Analysis (3), CS403PC Operating Systems (3), CS404PC Database Management Systems (3), CS405PC Software Engineering (3).",
                "Clause 2.2.2: 2-2 Labs, Project & Mandatory Course: CS406PC Operating Systems Lab (1), CS407PC DBMS Lab (1), CS408PC Real-Time / Societal Research Project (2), CS409PC Skill Development Course Node JS / React JS / Django (1), and *MC410 Constitution of India (0 credits, mandatory).",
            ],
            [
                "## 5. III Year I Semester (3-1) Syllabus & Subjects - R22 B.Tech CSE",
                "Clause 3.1.1: The 3-1 semester (III Year I Semester) R22 B.Tech CSE syllabus and subjects carry 20 total credits: CS501PC Design and Analysis of Algorithms (4), CS502PC Computer Networks (3), CS503PC DevOps (3), Professional Elective - I (3), Professional Elective - II (3).",
                "Clause 3.1.2: 3-1 Labs and Mandatory Course: CS504PC Computer Networks Lab (1), CS505PC DevOps Lab (1), EN508HS Advanced English Communication Skills Lab (1), CS506PC Skill Development Course UI Design - Flutter (1), and *MC510 Intellectual Property Rights (0 credits, mandatory).",
            ],
            [
                "## 6. III Year II Semester (3-2) Syllabus & Subjects - R22 B.Tech CSE",
                "Clause 3.2.1: The 3-2 semester (III Year II Semester) R22 B.Tech CSE syllabus and subjects carry 20 total credits: CS601PC Machine Learning (3), CS602PC Formal Languages and Automata Theory (3), CS603PC Artificial Intelligence (3), Professional Elective - III (3), Open Elective - I (3).",
                "Clause 3.2.2: 3-2 Labs and Mini Project: CS604PC Machine Learning Lab (1), CS605PC Artificial Intelligence Lab (1), Professional Elective - III Lab (1), CS606PC Industrial Oriented Mini Project / Internship / Big Data - Spark (2), and *MC609 Environmental Science for Lateral Entry (0).",
            ],
            [
                "## 7. IV Year I Semester (4-1) Syllabus & Subjects - R22 B.Tech CSE",
                "Clause 4.1.1: The 4-1 semester (IV Year I Semester) R22 B.Tech CSE syllabus and subjects carry 20 total credits: CS701PC Cryptography and Network Security (3), CS702PC Compiler Design (3), Professional Elective - IV (3), Professional Elective - V (3), Open Elective - II (3).",
                "Clause 4.1.2: 4-1 Labs and Project: CS703PC Cryptography and Network Security Lab (1), CS704PC Compiler Design Lab (1), and CS705PC Project Stage - I (3 credits). Theory courses use 40 CIE and 60 SEE marks.",
            ],
            [
                "## 8. IV Year II Semester (4-2) Syllabus & Subjects - R22 B.Tech CSE",
                "Clause 4.2.1: The 4-2 semester (IV Year II Semester) R22 B.Tech CSE syllabus and subjects carry 20 total credits: (1) CS801PC Organizational Behavior (3 credits, 40 CIE / 60 SEE); (2) Professional Elective - VI (3 credits); (3) Open Elective - III (3 credits); (4) CS802PC Project Stage - II including Seminar (11 credits).",
                "Clause 4.2.2: Common Professional Elective - VI (PE-VI) subjects in 4-2 include Cloud Security, Human-Computer Interaction, Software Process and Project Management, and Robotic Process Automation. Total B.Tech R22 degree credits across all 8 semesters (1-1 to 4-2) are 160 credits.",
            ],
        ],
    )

    out_pdf = settings.data_dir / "MRECW_R22_CSE_All_Years_Curriculum.pdf"
    out_pdf.parent.mkdir(parents=True, exist_ok=True)
    out_pdf.write_bytes(pdf_bytes)

    with get_connection() as conn:
        old_rows = conn.execute(
            "SELECT id FROM documents WHERE institution_id = ? AND title LIKE ?",
            ("inst-mrecw-demo", "R22 B.Tech CSE%"),
        ).fetchall()
        for r in old_rows:
            conn.execute("DELETE FROM document_chunks_fts WHERE document_id = ?", (r["id"],))
            conn.execute("DELETE FROM documents WHERE id = ?", (r["id"],))

    doc = ingest_pdf_document(
        institution_id="inst-mrecw-demo",
        title="R22 B.Tech CSE All Years (1-1 to 4-2) Course Structure & Syllabus",
        programme="B.Tech",
        regulation_code="R22",
        admission_batch="ALL",
        doc_type="syllabus",
        version_label="R22-All-Years-2026",
        pdf_bytes=pdf_bytes,
        uploaded_by="user-mrecw-admin",
        initial_status="published",
        review_notes="Compiled from public web references (MRECW / JNTUH R22 CSE 1-1 through 4-2).",
    )
    print("Ingested & published:", doc["id"], doc["title"], doc["page_count"], "pages,", doc["chunk_count"], "chunks")

    for sem in ["1-1 syllabus", "2-2 subjects", "3-2 syllabus", "4-2 subjects"]:
        res = retrieve_and_answer(
            institution_id="inst-mrecw-demo",
            question=sem,
            programme="B.Tech",
            regulation_code="R22",
            admission_batch="2023-2027",
        )
        print(sem, "->", res["verdict"], "cites:", len(res["citations"]))


if __name__ == "__main__":
    main()
