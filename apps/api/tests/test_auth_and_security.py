from __future__ import annotations

import os
import tempfile
from pathlib import Path

import pytest
from fastapi.testclient import TestClient


@pytest.fixture()
def client(tmp_path: Path, monkeypatch: pytest.MonkeyPatch):
    monkeypatch.setenv("UNIREG_DATA_DIR", str(tmp_path))
    from app import config, main

    # Rebuild settings pointing to tmp_path for clean isolated test DB
    fresh_settings = config.Settings(data_dir=tmp_path)
    monkeypatch.setattr(config, "settings", fresh_settings)
    from app import db, ingestion
    monkeypatch.setattr(db, "settings", fresh_settings)
    monkeypatch.setattr(ingestion, "settings", fresh_settings)

    with TestClient(main.app) as c:
        yield c


def _login(client: TestClient, email: str) -> str:
    resp = client.post("/api/auth/login", json={"email": email, "password": "unireg-demo-2026"})
    assert resp.status_code == 200, resp.text
    return resp.json()["token"]


def test_login_and_role_boundaries(client: TestClient):
    bad = client.post("/api/auth/login", json={"email": "student@mrecw.demo", "password": "wrong"})
    assert bad.status_code == 401

    student_token = _login(client, "student@mrecw.demo")
    headers = {"Authorization": f"Bearer {student_token}"}

    # Student cannot access admin overview or regulation comparison
    assert client.get("/api/workspace/admin/overview", headers=headers).status_code == 403
    assert (
        client.post(
            "/api/chat/compare",
            headers=headers,
            json={
                "topic": "attendance",
                "programme": "B.Tech",
                "left_regulation": "R20",
                "right_regulation": "R22",
            },
        ).status_code
        == 403
    )

    # Faculty CAN compare rules, still cannot access admin overview
    faculty_token = _login(client, "faculty@mrecw.demo")
    f_headers = {"Authorization": f"Bearer {faculty_token}"}
    cmp_resp = client.post(
        "/api/chat/compare",
        headers=f_headers,
        json={
            "topic": "condonation fee",
            "programme": "B.Tech",
            "left_regulation": "R20",
            "right_regulation": "R22",
        },
    )
    assert cmp_resp.status_code == 200
    assert client.get("/api/workspace/admin/overview", headers=f_headers).status_code == 403


def test_institution_isolation_and_draft_hiding(client: TestClient):
    # Student at MRECW only sees published MRECW documents (2), NOT the in_review draft (3rd doc) and NOT Veritas docs
    s_token = _login(client, "student@mrecw.demo")
    s_docs = client.get("/api/documents", headers={"Authorization": f"Bearer {s_token}"}).json()["documents"]
    assert len(s_docs) == 2
    assert all(d["status"] == "published" for d in s_docs)

    # Admin at MRECW sees all 3 MRECW documents including the draft
    a_token = _login(client, "admin@mrecw.demo")
    a_docs = client.get("/api/documents", headers={"Authorization": f"Bearer {a_token}"}).json()["documents"]
    assert len(a_docs) == 3
    draft = [d for d in a_docs if d["status"] == "in_review"][0]

    # Veritas student cannot view MRECW's published document
    v_token = _login(client, "student@veritas.demo")
    cross = client.get(
        f"/api/documents/{s_docs[0]['id']}",
        headers={"Authorization": f"Bearer {v_token}"},
    )
    assert cross.status_code == 404

    # MRECW student cannot directly view MRECW's draft document
    draft_resp = client.get(
        f"/api/documents/{draft['id']}",
        headers={"Authorization": f"Bearer {s_token}"},
    )
    assert draft_resp.status_code == 403
