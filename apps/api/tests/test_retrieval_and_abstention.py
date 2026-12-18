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


def test_grounded_retrieval_and_abstention_gate(client: TestClient):
    token = client.post(
        "/api/auth/login",
        json={"email": "student@mrecw.demo", "password": "unireg-demo-2026"},
    ).json()["token"]
    headers = {"Authorization": f"Bearer {token}"}

    # 1. Grounded attendance question
    r1 = client.post(
        "/api/chat/ask",
        headers=headers,
        json={"question": "What is the minimum attendance and condonation fee in R22?"},
    ).json()
    assert r1["verdict"] == "grounded"
    assert any("75" in c["quote"] for c in r1["citations"])
    assert all(c["validated"] is True for c in r1["citations"])

    # 2. Unsupported hostel question -> abstains honestly
    r2 = client.post(
        "/api/chat/ask",
        headers=headers,
        json={"question": "What is the hostel curfew time and mess refund fee?"},
    ).json()
    assert r2["verdict"] == "abstained"
    assert r2["citations"] == []
    assert "Unavailable" in r2["answer"]

    # 3. Draft-only topic ("mercy chance") -> abstains with draft notice
    r3 = client.post(
        "/api/chat/ask",
        headers=headers,
        json={"question": "Am I eligible for the 2026 mercy chance supplementary examination?"},
    ).json()
    assert r3["verdict"] == "abstained"
    assert r3["pending_draft_notice"] is not None

    # 4. Admin evaluation suite passes all 5 cases
    admin_token = client.post(
        "/api/auth/login",
        json={"email": "admin@mrecw.demo", "password": "unireg-demo-2026"},
    ).json()["token"]
    ev = client.post(
        "/api/workspace/admin/evaluate",
        headers={"Authorization": f"Bearer {admin_token}"},
    )
    assert ev.status_code == 200
    ev_data = ev.json()
    assert ev_data["passed_cases"] == ev_data["total_cases"]
    assert ev_data["citation_precision"] == 1.0
    assert ev_data["abstention_accuracy"] == 1.0
