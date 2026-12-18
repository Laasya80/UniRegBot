from __future__ import annotations

from pathlib import Path

import pytest
from fastapi.testclient import TestClient


@pytest.fixture()
def client(tmp_path: Path, monkeypatch: pytest.MonkeyPatch):
    from app import config, db, ingestion, main

    fresh_settings = config.Settings(data_dir=tmp_path)
    monkeypatch.setattr(config, "settings", fresh_settings)
    monkeypatch.setattr(db, "settings", fresh_settings)
    monkeypatch.setattr(ingestion, "settings", fresh_settings)

    with TestClient(main.app) as c:
        yield c


def test_decimal_calculators_use_verified_policy_versions(client: TestClient):
    token = client.post(
        "/api/auth/login",
        json={"email": "student@mrecw.demo", "password": "unireg-demo-2026"},
    ).json()["token"]
    headers = {"Authorization": f"Bearer {token}"}

    # Attendance: 70/100 -> 70.00%, condonation eligible with medical certificate, needs 20 consecutive classes for 75%
    att = client.post(
        "/api/calculators/attendance",
        headers=headers,
        json={
            "programme": "B.Tech",
            "regulation_code": "R22",
            "admission_batch": "2023-2027",
            "classes_held": 100,
            "classes_attended": 70,
            "medical_certificate": True,
            "upcoming_classes": 20,
        },
    )
    assert att.status_code == 200
    att_data = att.json()
    assert att_data["eligibility"] == "CONDONATION_ELIGIBLE"
    assert att_data["metrics"]["current_percentage"] == "70.00"
    assert att_data["metrics"]["projected_percentage_if_all_attended"] == "75.00"
    assert att_data["metrics"]["classes_needed_for_regular"] == 20
    assert att_data["provenance"]["version_label"] == "R22-Verified-v1"

    # Promotion Year 2 -> 3 with 44 credits: eligible under R20 (needs 40), NOT eligible under R22 (needs 48)
    p_r22 = client.post(
        "/api/calculators/promotion",
        headers=headers,
        json={
            "programme": "B.Tech",
            "regulation_code": "R22",
            "admission_batch": "2023-2027",
            "current_year": 2,
            "earned_credits": "44",
            "active_backlogs": 2,
        },
    ).json()
    assert p_r22["eligible"] is False
    assert p_r22["metrics"]["required_credits"] == "48.00"

    p_r20 = client.post(
        "/api/calculators/promotion",
        headers=headers,
        json={
            "programme": "B.Tech",
            "regulation_code": "R20",
            "admission_batch": "ALL",
            "current_year": 2,
            "earned_credits": "44",
            "active_backlogs": 2,
        },
    ).json()
    assert p_r20["eligible"] is True
    assert p_r20["metrics"]["required_credits"] == "40.00"

    # SGPA / CGPA exact Decimal calculation
    sgpa = client.post(
        "/api/calculators/sgpa-cgpa",
        headers=headers,
        json={
            "programme": "B.Tech",
            "regulation_code": "R22",
            "admission_batch": "2023-2027",
            "courses": [
                {"course_code": "CS501", "credits": "4", "grade_point": "9"},
                {"course_code": "CS502", "credits": "3", "grade_point": "8"},
                {"course_code": "CS503", "credits": "3", "grade_point": "10"},
            ],
            "prior_cgpa": "8.00",
            "prior_credits": "80",
        },
    ).json()
    # (36 + 24 + 30) / 10 = 9.00; cumulative: (640 + 90) / 90 = 8.11
    assert sgpa["metrics"]["sgpa"] == "9.00"
    assert sgpa["metrics"]["cgpa"] == "8.11"

    # Graduation check: 160 credits, 7.80 CGPA, 0 backlogs -> First Class with Distinction
    grad = client.post(
        "/api/calculators/graduation",
        headers=headers,
        json={
            "programme": "B.Tech",
            "regulation_code": "R22",
            "admission_batch": "2023-2027",
            "total_earned_credits": "160",
            "cgpa": "7.80",
            "mandatory_non_credit_completed": True,
            "active_backlogs": 0,
        },
    ).json()
    assert grad["eligible"] is True
    assert grad["award_class"] == "First Class with Distinction"
