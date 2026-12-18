from __future__ import annotations

from pathlib import Path

import pymupdf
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


def _make_sample_pdf(text: str) -> bytes:
    doc = pymupdf.open()
    page = doc.new_page()
    page.insert_textbox(pymupdf.Rect(48, 48, 540, 780), text, fontsize=11)
    data = doc.tobytes()
    doc.close()
    return data


def test_upload_duplicate_rejection_and_publish_flow(client: TestClient):
    admin_token = client.post(
        "/api/auth/login",
        json={"email": "admin@mrecw.demo", "password": "unireg-demo-2026"},
    ).json()["token"]
    student_token = client.post(
        "/api/auth/login",
        json={"email": "student@mrecw.demo", "password": "unireg-demo-2026"},
    ).json()["token"]

    a_headers = {"Authorization": f"Bearer {admin_token}"}
    s_headers = {"Authorization": f"Bearer {student_token}"}

    pdf_bytes = _make_sample_pdf(
        "Clause 9.1: Revaluation fee for each theory subject under R22 is INR 1,200 within 7 days of result declaration."
    )

    # Upload enters in_review, NOT published
    up = client.post(
        "/api/documents/upload",
        headers=a_headers,
        files={"file": ("revaluation_circular.pdf", pdf_bytes, "application/pdf")},
        data={
            "title": "Revaluation Circular 2026",
            "programme": "B.Tech",
            "regulation_code": "R22",
            "admission_batch": "ALL",
            "doc_type": "circular",
            "version_label": "v1.0",
        },
    )
    assert up.status_code == 201, up.text
    doc_id = up.json()["document"]["id"]
    assert up.json()["document"]["status"] == "in_review"

    # Duplicate upload with identical PDF bytes is rejected (409)
    dup = client.post(
        "/api/documents/upload",
        headers=a_headers,
        files={"file": ("revaluation_copy.pdf", pdf_bytes, "application/pdf")},
        data={"title": "Revaluation Copy"},
    )
    assert dup.status_code == 409

    # Before publishing, student query about revaluation fee abstains (with pending_draft_notice)
    q1 = client.post(
        "/api/chat/ask",
        headers=s_headers,
        json={"question": "What is the revaluation fee per theory subject?"},
    )
    assert q1.status_code == 200
    assert q1.json()["verdict"] == "abstained"
    assert q1.json()["pending_draft_notice"] is not None

    # Admin approves and publishes
    tr = client.post(
        f"/api/documents/{doc_id}/transition",
        headers=a_headers,
        json={"target_status": "published", "review_notes": "Verified by exam controller"},
    )
    assert tr.status_code == 200
    assert tr.json()["document"]["status"] == "published"

    # Now student query succeeds with grounded quote and exact page 1 citation
    q2 = client.post(
        "/api/chat/ask",
        headers=s_headers,
        json={"question": "What is the revaluation fee per theory subject?"},
    )
    assert q2.status_code == 200
    body = q2.json()
    assert body["verdict"] == "grounded"
    assert len(body["citations"]) >= 1
    assert "1,200" in body["citations"][0]["quote"]
    assert body["citations"][0]["page_number"] == 1

    # Page PNG rendering works for published doc
    img = client.get(f"/api/documents/{doc_id}/pages/1/image", headers=s_headers)
    assert img.status_code == 200
    assert img.headers["content-type"] == "image/png"
