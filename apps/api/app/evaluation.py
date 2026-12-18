from __future__ import annotations

import json
from typing import Any

from .db import get_connection, log_audit, new_id, utc_now
from .retrieval import retrieve_and_answer


def run_evaluation_suite(*, institution_id: str, actor_id: str) -> dict[str, Any]:
    """Run deterministic verification cases covering grounded retrieval, cross-regulation scope, and honest abstention."""
    cases = [
        {
            "id": "eval-att-r22",
            "name": "R22 Minimum & Condonation Attendance",
            "question": "What is the minimum attendance requirement and medical condonation band?",
            "programme": "B.Tech",
            "regulation_code": "R22",
            "admission_batch": "2023-2027",
            "expected_verdict": "grounded",
            "expected_substrings": ["75", "65"],
        },
        {
            "id": "eval-promo-r22",
            "name": "R22 Promotion Credits Year II to Year III",
            "question": "How many credits are required for promotion from II year to III year?",
            "programme": "B.Tech",
            "regulation_code": "R22",
            "admission_batch": "2023-2027",
            "expected_verdict": "grounded",
            "expected_substrings": ["60%", "48"],
        },
        {
            "id": "eval-grad-r22",
            "name": "R22 Graduation Total Credits & CGPA",
            "question": "What are the total credits and minimum CGPA required for award of B.Tech degree?",
            "programme": "B.Tech",
            "regulation_code": "R22",
            "admission_batch": "2023-2027",
            "expected_verdict": "grounded",
            "expected_substrings": ["160", "5.0"],
        },
        {
            "id": "eval-abstain-unsupported",
            "name": "Abstain on Uncovered Hostel / Sports Policy",
            "question": "What is the hostel curfew timing and mess refund procedure?",
            "programme": "B.Tech",
            "regulation_code": "R22",
            "admission_batch": "2023-2027",
            "expected_verdict": "abstained",
            "expected_substrings": [],
        },
        {
            "id": "eval-abstain-missing-reg",
            "name": "Abstain on Non-Existent Regulation R99",
            "question": "What is the minimum attendance requirement?",
            "programme": "B.Tech",
            "regulation_code": "R99",
            "admission_batch": "2026-2030",
            "expected_verdict": "abstained",
            "expected_substrings": [],
        },
    ]

    results: list[dict[str, Any]] = []
    grounded_total = 0
    grounded_valid_citations = 0
    abstain_total = 0
    abstain_correct = 0
    passed = 0

    for c in cases:
        res = retrieve_and_answer(
            institution_id=institution_id,
            question=c["question"],
            programme=c["programme"],
            regulation_code=c["regulation_code"],
            admission_batch=c["admission_batch"],
        )
        verdict_ok = res["verdict"] == c["expected_verdict"]
        combined_text = (res["answer"] + " " + " ".join(ct["quote"] for ct in res["citations"])).lower()
        substrings_ok = all(s.lower() in combined_text for s in c["expected_substrings"])

        if c["expected_verdict"] == "grounded":
            grounded_total += 1
            if res["citations"] and all(ct["validated"] for ct in res["citations"]):
                grounded_valid_citations += 1
        else:
            abstain_total += 1
            if res["verdict"] == "abstained":
                abstain_correct += 1

        case_passed = verdict_ok and substrings_ok
        if case_passed:
            passed += 1

        results.append(
            {
                "id": c["id"],
                "name": c["name"],
                "expected_verdict": c["expected_verdict"],
                "actual_verdict": res["verdict"],
                "citation_count": len(res["citations"]),
                "passed": case_passed,
            }
        )

    cit_precision = round(grounded_valid_citations / max(1, grounded_total), 4)
    abs_acc = round(abstain_correct / max(1, abstain_total), 4)
    run_id = new_id()
    now = utc_now()

    with get_connection() as conn:
        conn.execute(
            """
            INSERT INTO evaluation_runs (
                id, institution_id, run_by, total_cases, passed_cases,
                citation_precision, abstention_accuracy, results_json, created_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                run_id,
                institution_id,
                actor_id,
                len(cases),
                passed,
                cit_precision,
                abs_acc,
                json.dumps(results),
                now,
            ),
        )
        log_audit(
            conn,
            institution_id=institution_id,
            actor_id=actor_id,
            actor_role="admin",
            action="evaluation.executed",
            resource_type="evaluation_run",
            resource_id=run_id,
            details={"passed": passed, "total": len(cases)},
        )

    return {
        "id": run_id,
        "total_cases": len(cases),
        "passed_cases": passed,
        "citation_precision": cit_precision,
        "abstention_accuracy": abs_acc,
        "results": results,
        "created_at": now,
    }
