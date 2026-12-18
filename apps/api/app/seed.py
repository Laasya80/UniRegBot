from __future__ import annotations

import json
import pymupdf

from .db import get_connection, init_db, new_id, utc_now
from .ingestion import ingest_pdf_document
from .security import hash_password


def _build_pdf_bytes(title: str, subtitle: str, pages_content: list[list[str]]) -> bytes:
    """Create clean, readable sample academic regulation PDFs with page-level structure."""
    doc = pymupdf.open()
    for page_idx, lines in enumerate(pages_content, start=1):
        page = doc.new_page(width=595, height=842)  # A4
        # Subtle header bar
        page.insert_text(
            (48, 42),
            f"{title}  |  {subtitle}",
            fontsize=9,
            fontname="helv",
            color=(0.35, 0.42, 0.52),
        )
        page.insert_text(
            (48, 56),
            "SAMPLE REFERENCE REGULATION FOR LOCAL UNIREGBOT DEMONSTRATION",
            fontsize=7.5,
            fontname="helv",
            color=(0.06, 0.46, 0.43),
        )
        page.draw_line((48, 66), (547, 66), color=(0.82, 0.86, 0.90), width=0.8)

        y = 92
        for line in lines:
            is_heading = line.startswith("## ")
            text = line[3:] if is_heading else line
            font_size = 13 if is_heading else 10.2
            color = (0.04, 0.09, 0.16) if is_heading else (0.16, 0.22, 0.30)
            if is_heading:
                y += 6
            rect = pymupdf.Rect(48, y, 547, 790)
            written = page.insert_textbox(
                rect,
                text,
                fontsize=font_size,
                fontname="helv",
                color=color,
                lineheight=1.38,
            )
            # Estimate consumed vertical height
            approx_lines = max(1, (len(text) // 82) + text.count("\n") + 1)
            y += approx_lines * (font_size * 1.42) + (6 if is_heading else 4)
            if written < 0:
                y += 14

        page.draw_line((48, 804), (547, 804), color=(0.85, 0.88, 0.92), width=0.6)
        page.insert_text(
            (48, 820),
            f"UniRegBot Demo Policy Archive — Page {page_idx} of {len(pages_content)}",
            fontsize=8.5,
            fontname="helv",
            color=(0.45, 0.52, 0.60),
        )

    data = doc.tobytes()
    doc.close()
    return data


def ensure_seeded() -> None:
    init_db()
    with get_connection() as conn:
        existing = conn.execute("SELECT COUNT(*) AS c FROM institutions").fetchone()["c"]
        if existing > 0:
            return

        now = utc_now()
        inst_mrecw = "inst-mrecw-demo"
        inst_veritas = "inst-veritas-demo"

        conn.execute(
            "INSERT INTO institutions (id, code, name, short_name, created_at) VALUES (?, ?, ?, ?, ?)",
            (inst_mrecw, "MRECW-DEMO", "Malla Reddy Engineering College for Women (Demo)", "MRECW Demo", now),
        )
        conn.execute(
            "INSERT INTO institutions (id, code, name, short_name, created_at) VALUES (?, ?, ?, ?, ?)",
            (inst_veritas, "VERITAS-DEMO", "Veritas Institute of Technology (Demo)", "Veritas Demo", now),
        )

        demo_pw_hash = hash_password("unireg-demo-2026")
        users = [
            ("user-mrecw-student", "student@mrecw.demo", "Ananya Rao", inst_mrecw, "student", "B.Tech", "R22", "2023-2027"),
            ("user-mrecw-faculty", "faculty@mrecw.demo", "Dr. Kavitha Sharma", inst_mrecw, "faculty", "B.Tech", "R22", "ALL"),
            ("user-mrecw-admin", "admin@mrecw.demo", "Prof. Rajeshwari Nair", inst_mrecw, "admin", "B.Tech", "R22", "ALL"),
            ("user-veritas-student", "student@veritas.demo", "Vikram Menon", inst_veritas, "student", "M.Tech", "R24", "2025-2027"),
        ]
        for uid, email, name, iid, role, prog, reg, batch in users:
            conn.execute(
                """
                INSERT INTO profiles (
                    id, email, password_hash, full_name, institution_id, role,
                    programme, regulation_code, admission_batch, created_at
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                """,
                (uid, email, demo_pw_hash, name, iid, role, prog, reg, batch, now),
            )

    # Generate and ingest realistic sample PDFs outside the initial transaction
    r22_pdf = _build_pdf_bytes(
        "MRECW Sample R22 B.Tech Regulations",
        "Programme: B.Tech | Batch: 2023-2027 onward",
        [
            [
                "## 1. Short Title and Applicability",
                "Clause 1.1: These regulations are designated as R22 B.Tech Academic Regulations (Demo Sample) and apply to students admitted into the 4-year B.Tech degree programme from the 2023-2027 admission batch onward.",
                "Clause 1.2: The B.Tech programme comprises 8 semesters across 4 academic years. Total required credits for the award of the B.Tech degree under R22 shall be 160 credits.",
                "Clause 2.1: Each academic year consists of two regular semesters with 40 credits distributed across Year I, 40 credits in Year II, 40 credits in Year III, and 40 credits in Year IV.",
            ],
            [
                "## 5. Attendance Requirements and Condonation",
                "Clause 5.1: A student is eligible to appear for the Semester End Examination (SEE) only if the student maintains a minimum of 75.00% aggregate attendance across all registered courses in that semester.",
                "Clause 5.2: Shortage of attendance between 65.00% and 74.99% may be condoned by the Academic Council on genuine medical or unavoidable grounds supported by an authentic medical certificate submitted before the deadline, subject to payment of a condonation fee of INR 1,000.",
                "Clause 5.3: A student whose aggregate attendance falls below 65.00% in a semester shall be detained and is not permitted to take the Semester End Examination; the student must re-register for that semester in the subsequent academic year.",
            ],
            [
                "## 6. Promotion Rules and Credit Thresholds",
                "Clause 6.1: Promotion from Year I to Year II requires earning at least 50% of the 40 Year I credits (minimum 20 credits) by the end of the Year I supplementary cycle.",
                "Clause 6.2: Promotion from Year II to Year III requires earning at least 60% of the 80 cumulative credits of Year I and Year II combined (minimum 48 credits).",
                "Clause 6.3: Promotion from Year III to Year IV requires earning at least 60% of the 120 cumulative credits of Year I, Year II, and Year III combined (minimum 72 credits).",
                "Clause 6.4: Students failing to meet the promotion credit threshold shall be detained in the same academic year until the required credits are earned through supplementary examinations.",
            ],
            [
                "## 7. Evaluation and 10-Point Letter Grading Scale",
                "Clause 7.1: Course assessment consists of Continuous Internal Evaluation (CIE) for 40 marks and Semester End Examination (SEE) for 60 marks. Minimum passing mark requires 35% in SEE and 40% aggregate.",
                "Clause 7.2: Letter grades and grade points on the 10-point scale: O (Outstanding) = 10, A+ (Excellent) = 9, A (Very Good) = 8, B+ (Good) = 7, B (Above Average) = 6, C (Average) = 5, F (Fail) = 0, Ab (Absent) = 0. Minimum passing grade point is 5.0 (Grade C).",
                "Clause 7.3: SGPA is computed as the credit-weighted mean of grade points in a semester: SGPA = Sum(Ci * Gi) / Sum(Ci). CGPA is computed cumulatively across all semesters using unique course credits.",
            ],
            [
                "## 8. Award of Degree and Graduation Requirements",
                "Clause 8.1: To qualify for graduation and the B.Tech degree under R22, a student must earn all 160 prescribed credits, clear all active backlogs (0 backlogs), achieve a minimum CGPA of 5.00, and complete all mandatory non-credit courses (Induction, Environmental Science, Indian Constitution).",
                "Clause 8.2: Class classification for award of degree: First Class with Distinction for CGPA >= 7.50 (with no F-grade history after Year I or within stipulated 4 years), First Class for CGPA >= 6.50 and < 7.50, Second Class for CGPA >= 5.50 and < 6.50, and Pass Class for CGPA >= 5.00 and < 5.50.",
            ],
        ],
    )

    r22_doc = ingest_pdf_document(
        institution_id="inst-mrecw-demo",
        title="R22 B.Tech Academic Regulations (Sample)",
        programme="B.Tech",
        regulation_code="R22",
        admission_batch="ALL",
        doc_type="regulation",
        version_label="R22-v1.0-demo",
        pdf_bytes=r22_pdf,
        uploaded_by="user-mrecw-admin",
        initial_status="published",
        review_notes="Published sample R22 policy for local demonstration.",
    )

    r20_pdf = _build_pdf_bytes(
        "MRECW Sample R20 B.Tech Regulations",
        "Programme: B.Tech | Batch: 2020-2024 to 2022-2026",
        [
            [
                "## 1. R20 Applicability and Credit Structure",
                "Clause 1.1: The R20 B.Tech Academic Regulations (Demo Sample) govern students admitted between academic years 2020-2021 and 2022-2023. Total required credits for graduation remain 160 credits.",
            ],
            [
                "## 5. R20 Attendance and Condonation Policy",
                "Clause 5.1: Minimum required aggregate attendance for Semester End Examination eligibility is 75.00%.",
                "Clause 5.2: Attendance between 65.00% and 74.99% may be condoned on valid medical grounds with a condonation fee of INR 500 under R20.",
                "Clause 5.3: Attendance below 65.00% results in mandatory semester detention.",
            ],
            [
                "## 6. R20 Promotion Credit Thresholds",
                "Clause 6.1: Promotion from Year I to Year II requires earning at least 50% of Year I credits (20 of 40 credits).",
                "Clause 6.2: Under R20, promotion from Year II to Year III requires earning at least 50% of cumulative Year I and Year II credits (minimum 40 of 80 credits).",
                "Clause 6.3: Under R20, promotion from Year III to Year IV requires earning at least 50% of cumulative Year I, II, and III credits (minimum 60 of 120 credits).",
            ],
            [
                "## 8. R20 Grading and Graduation",
                "Clause 8.1: Evaluation uses 30 marks CIE and 70 marks SEE. Minimum passing grade point is 5.0 (Grade C) on a 10-point scale.",
                "Clause 8.2: Graduation requires 160 credits, minimum CGPA 5.00, and zero active backlogs. First Class with Distinction requires CGPA >= 7.50, First Class >= 6.50, Second Class >= 5.50.",
            ],
        ],
    )

    r20_doc = ingest_pdf_document(
        institution_id="inst-mrecw-demo",
        title="R20 B.Tech Academic Regulations (Sample)",
        programme="B.Tech",
        regulation_code="R20",
        admission_batch="ALL",
        doc_type="regulation",
        version_label="R20-v1.0-demo",
        pdf_bytes=r20_pdf,
        uploaded_by="user-mrecw-admin",
        initial_status="published",
        review_notes="Published sample R20 policy for side-by-side regulation comparison.",
    )

    draft_mercy_pdf = _build_pdf_bytes(
        "DRAFT Circular: Special Mercy Chance 2026",
        "Status: IN REVIEW (Unpublished Draft)",
        [
            [
                "## Draft Proposal: Mercy Chance Examination 2026",
                "Clause 1.1: Outgoing R22 and R20 students who completed coursework but carry up to 3 backlog subjects may apply for a Special Mercy Chance Supplementary Examination scheduled for June 2026.",
                "Clause 1.2: The proposed special registration fee is INR 2,500 per subject, subject to Academic Council ratification.",
            ],
            [
                "## Draft Eligibility Note",
                "Clause 2.1: Students with prior malpractice suspensions are excluded from the 2026 mercy chance window.",
            ],
        ],
    )

    ingest_pdf_document(
        institution_id="inst-mrecw-demo",
        title="Draft Examination Circular: Mercy Chance 2026",
        programme="B.Tech",
        regulation_code="R22",
        admission_batch="ALL",
        doc_type="circular",
        version_label="Draft-0.9",
        pdf_bytes=draft_mercy_pdf,
        uploaded_by="user-mrecw-admin",
        initial_status="in_review",
        review_notes="Awaiting Academic Council sign-off before publication.",
    )

    veritas_pdf = _build_pdf_bytes(
        "Veritas M.Tech R24 Academic Regulations",
        "Programme: M.Tech | Batch: 2025-2027",
        [
            [
                "## 1. M.Tech R24 Credit & Attendance Rules",
                "Clause 1.1: Veritas M.Tech R24 requires 68 total credits across 4 semesters with a minimum graduation CGPA of 6.00.",
                "Clause 2.1: Minimum attendance is 75.00%, with medical condonation allowed between 65.00% and 74.99% (fee INR 1,500).",
            ]
        ],
    )

    veritas_doc = ingest_pdf_document(
        institution_id="inst-veritas-demo",
        title="Veritas M.Tech R24 Regulations (Sample)",
        programme="M.Tech",
        regulation_code="R24",
        admission_batch="2025-2027",
        doc_type="regulation",
        version_label="R24-v1.0-demo",
        pdf_bytes=veritas_pdf,
        uploaded_by="user-veritas-student",
        initial_status="published",
        review_notes="Published sample Veritas policy for multi-tenant isolation checks.",
    )

    # Seed verified policy rule versions for deterministic Decimal calculators
    r22_rules = {
        "attendance": {
            "min_regular_pct": "75.00",
            "min_condonation_pct": "65.00",
            "condonation_fee": "INR 1,000",
        },
        "credits": {"backlog_warning_threshold": 5},
        "promotion": {
            "year_1_to_2": {
                "label": "Year I to Year II Promotion",
                "min_credit_pct": "50",
                "reference_cumulative_credits": "40",
                "fixed_min_credits": "20",
                "max_backlogs": None,
            },
            "year_2_to_3": {
                "label": "Year II to Year III Promotion",
                "min_credit_pct": "60",
                "reference_cumulative_credits": "80",
                "fixed_min_credits": "48",
                "max_backlogs": None,
            },
            "year_3_to_4": {
                "label": "Year III to Year IV Promotion",
                "min_credit_pct": "60",
                "reference_cumulative_credits": "120",
                "fixed_min_credits": "72",
                "max_backlogs": None,
            },
        },
        "grading": {
            "max_grade_point": "10.0",
            "min_pass_grade_point": "5.0",
            "cgpa_to_pct_offset": "0.5",
        },
        "graduation": {
            "total_required_credits": "160",
            "min_cgpa": "5.00",
            "award_classes": [
                {"label": "First Class with Distinction", "min_cgpa": "7.50"},
                {"label": "First Class", "min_cgpa": "6.50"},
                {"label": "Second Class", "min_cgpa": "5.50"},
                {"label": "Pass Class", "min_cgpa": "5.00"},
            ],
        },
    }

    r20_rules = {
        "attendance": {
            "min_regular_pct": "75.00",
            "min_condonation_pct": "65.00",
            "condonation_fee": "INR 500",
        },
        "credits": {"backlog_warning_threshold": 6},
        "promotion": {
            "year_1_to_2": {
                "label": "Year I to Year II Promotion (R20)",
                "min_credit_pct": "50",
                "reference_cumulative_credits": "40",
                "fixed_min_credits": "20",
                "max_backlogs": None,
            },
            "year_2_to_3": {
                "label": "Year II to Year III Promotion (R20)",
                "min_credit_pct": "50",
                "reference_cumulative_credits": "80",
                "fixed_min_credits": "40",
                "max_backlogs": None,
            },
            "year_3_to_4": {
                "label": "Year III to Year IV Promotion (R20)",
                "min_credit_pct": "50",
                "reference_cumulative_credits": "120",
                "fixed_min_credits": "60",
                "max_backlogs": None,
            },
        },
        "grading": {
            "max_grade_point": "10.0",
            "min_pass_grade_point": "5.0",
            "cgpa_to_pct_offset": "0.5",
        },
        "graduation": {
            "total_required_credits": "160",
            "min_cgpa": "5.00",
            "award_classes": [
                {"label": "First Class with Distinction", "min_cgpa": "7.50"},
                {"label": "First Class", "min_cgpa": "6.50"},
                {"label": "Second Class", "min_cgpa": "5.50"},
                {"label": "Pass Class", "min_cgpa": "5.00"},
            ],
        },
    }

    veritas_rules = {
        "attendance": {
            "min_regular_pct": "75.00",
            "min_condonation_pct": "65.00",
            "condonation_fee": "INR 1,500",
        },
        "credits": {"backlog_warning_threshold": 3},
        "promotion": {
            "year_1_to_2": {
                "label": "M.Tech Year I to Year II Promotion",
                "min_credit_pct": "50",
                "reference_cumulative_credits": "34",
                "fixed_min_credits": "17",
                "max_backlogs": None,
            }
        },
        "grading": {
            "max_grade_point": "10.0",
            "min_pass_grade_point": "6.0",
            "cgpa_to_pct_offset": "0.5",
        },
        "graduation": {
            "total_required_credits": "68",
            "min_cgpa": "6.00",
            "award_classes": [
                {"label": "First Class with Distinction", "min_cgpa": "7.50"},
                {"label": "First Class", "min_cgpa": "6.50"},
                {"label": "Pass Class", "min_cgpa": "6.00"},
            ],
        },
    }

    now = utc_now()
    with get_connection() as conn:
        for iid, prog, reg, batch, label, doc_id, page_no, rules, admin_id in [
            ("inst-mrecw-demo", "B.Tech", "R22", "ALL", "R22-Verified-v1", r22_doc["id"], 2, r22_rules, "user-mrecw-admin"),
            ("inst-mrecw-demo", "B.Tech", "R20", "ALL", "R20-Verified-v1", r20_doc["id"], 2, r20_rules, "user-mrecw-admin"),
            ("inst-veritas-demo", "M.Tech", "R24", "2025-2027", "R24-Verified-v1", veritas_doc["id"], 1, veritas_rules, None),
        ]:
            conn.execute(
                """
                INSERT INTO policy_rule_versions (
                    id, institution_id, programme, regulation_code, admission_batch,
                    version_label, source_document_id, source_page, is_active,
                    rules_json, approved_by, created_at
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?, ?)
                """,
                (new_id(), iid, prog, reg, batch, label, doc_id, page_no, json.dumps(rules), admin_id, now),
            )
