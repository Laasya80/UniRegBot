from __future__ import annotations

import json
from fastapi import APIRouter, Depends, HTTPException, status

from ..calculators import (
    calculate_attendance,
    calculate_credits_and_backlogs,
    calculate_graduation,
    calculate_promotion,
    calculate_sgpa_cgpa,
)
from ..db import get_connection, log_audit, new_id, utc_now
from ..models import (
    AttendanceCalcRequest,
    CreditsBacklogsCalcRequest,
    GraduationCalcRequest,
    PolicyRuleVersionCreate,
    PromotionCalcRequest,
    SgpaCgpaCalcRequest,
    UserProfile,
)
from ..security import get_current_user, require_roles

router = APIRouter(prefix="/api/calculators", tags=["calculators"])


@router.get("/rules")
def list_policy_rule_versions(user: UserProfile = Depends(get_current_user)):
    with get_connection() as conn:
        rows = conn.execute(
            """
            SELECT prv.*, d.title AS source_document_title
            FROM policy_rule_versions prv
            LEFT JOIN documents d ON d.id = prv.source_document_id
            WHERE prv.institution_id = ?
            ORDER BY prv.is_active DESC, prv.created_at DESC
            """,
            (user.institution_id,),
        ).fetchall()
    items = []
    for r in rows:
        item = dict(r)
        item["rules"] = json.loads(item.pop("rules_json"))
        items.append(item)
    return {"rule_versions": items}


@router.post("/rules", status_code=status.HTTP_201_CREATED)
def create_policy_rule_version(
    payload: PolicyRuleVersionCreate,
    admin: UserProfile = Depends(require_roles("admin")),
):
    rid = new_id()
    now = utc_now()
    with get_connection() as conn:
        if payload.activate:
            conn.execute(
                """
                UPDATE policy_rule_versions
                SET is_active = 0
                WHERE institution_id = ? AND programme = ? AND regulation_code = ? AND admission_batch = ?
                """,
                (
                    admin.institution_id,
                    payload.programme,
                    payload.regulation_code,
                    payload.admission_batch,
                ),
            )
        conn.execute(
            """
            INSERT INTO policy_rule_versions (
                id, institution_id, programme, regulation_code, admission_batch,
                version_label, source_document_id, source_page, is_active,
                rules_json, approved_by, created_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                rid,
                admin.institution_id,
                payload.programme,
                payload.regulation_code,
                payload.admission_batch,
                payload.version_label,
                payload.source_document_id,
                payload.source_page,
                1 if payload.activate else 0,
                json.dumps(payload.rules_json),
                admin.id,
                now,
            ),
        )
        log_audit(
            conn,
            institution_id=admin.institution_id,
            actor_id=admin.id,
            actor_role=admin.role,
            action="policy_rule.created",
            resource_type="policy_rule_version",
            resource_id=rid,
            details={"version_label": payload.version_label, "regulation": payload.regulation_code},
        )
    return {"id": rid, "version_label": payload.version_label}


@router.post("/attendance")
def run_attendance(payload: AttendanceCalcRequest, user: UserProfile = Depends(get_current_user)):
    try:
        res = calculate_attendance(user.institution_id, payload)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    return res


@router.post("/credits-backlogs")
def run_credits_backlogs(
    payload: CreditsBacklogsCalcRequest, user: UserProfile = Depends(get_current_user)
):
    try:
        res = calculate_credits_and_backlogs(user.institution_id, payload)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    return res


@router.post("/promotion")
def run_promotion(payload: PromotionCalcRequest, user: UserProfile = Depends(get_current_user)):
    try:
        res = calculate_promotion(user.institution_id, payload)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    return res


@router.post("/sgpa-cgpa")
def run_sgpa_cgpa(payload: SgpaCgpaCalcRequest, user: UserProfile = Depends(get_current_user)):
    try:
        res = calculate_sgpa_cgpa(user.institution_id, payload)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    return res


@router.post("/graduation")
def run_graduation(payload: GraduationCalcRequest, user: UserProfile = Depends(get_current_user)):
    try:
        res = calculate_graduation(user.institution_id, payload)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    return res
