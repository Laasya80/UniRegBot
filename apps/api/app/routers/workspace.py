from __future__ import annotations

import json
from fastapi import APIRouter, Depends, HTTPException, status

from ..db import get_connection, log_audit, new_id, utc_now
from ..evaluation import run_evaluation_suite
from ..models import SavedNoteCreate, UserProfile
from ..security import get_current_user, require_roles

router = APIRouter(prefix="/api/workspace", tags=["workspace"])


@router.get("/notes")
def list_saved_notes(user: UserProfile = Depends(get_current_user)):
    with get_connection() as conn:
        rows = conn.execute(
            """
            SELECT sn.*, d.title AS document_title
            FROM saved_notes sn
            LEFT JOIN documents d ON d.id = sn.document_id
            WHERE sn.user_id = ? AND sn.institution_id = ?
            ORDER BY sn.created_at DESC
            """,
            (user.id, user.institution_id),
        ).fetchall()
    return {"notes": [dict(r) for r in rows]}


@router.post("/notes", status_code=status.HTTP_201_CREATED)
def create_saved_note(payload: SavedNoteCreate, user: UserProfile = Depends(get_current_user)):
    nid = new_id()
    now = utc_now()
    with get_connection() as conn:
        conn.execute(
            """
            INSERT INTO saved_notes (
                id, user_id, institution_id, document_id, page_number, clause_ref, quote_text, note_text, created_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                nid,
                user.id,
                user.institution_id,
                payload.document_id,
                payload.page_number,
                payload.clause_ref,
                payload.quote_text,
                payload.note_text.strip(),
                now,
            ),
        )
        row = conn.execute("SELECT * FROM saved_notes WHERE id = ?", (nid,)).fetchone()
    return {"note": dict(row)}


@router.delete("/notes/{note_id}")
def delete_saved_note(note_id: str, user: UserProfile = Depends(get_current_user)):
    with get_connection() as conn:
        cur = conn.execute(
            "DELETE FROM saved_notes WHERE id = ? AND user_id = ? AND institution_id = ?",
            (note_id, user.id, user.institution_id),
        )
        if cur.rowcount == 0:
            raise HTTPException(status_code=404, detail="Saved note not found")
    return {"ok": True}


@router.get("/admin/overview")
def admin_overview(admin: UserProfile = Depends(require_roles("admin"))):
    with get_connection() as conn:
        doc_stats = conn.execute(
            """
            SELECT status, COUNT(*) AS count, COALESCE(SUM(page_count), 0) AS pages, COALESCE(SUM(chunk_count), 0) AS chunks
            FROM documents
            WHERE institution_id = ?
            GROUP BY status
            """,
            (admin.institution_id,),
        ).fetchall()

        query_stats = conn.execute(
            """
            SELECT
                COUNT(*) AS total_answers,
                SUM(CASE WHEN verdict = 'grounded' THEN 1 ELSE 0 END) AS grounded_count,
                SUM(CASE WHEN verdict = 'abstained' THEN 1 ELSE 0 END) AS abstained_count
            FROM chat_messages cm
            JOIN chat_sessions cs ON cs.id = cm.session_id
            WHERE cs.institution_id = ? AND cm.role = 'assistant'
            """,
            (admin.institution_id,),
        ).fetchone()

        audits = conn.execute(
            """
            SELECT al.*, p.full_name AS actor_name, p.email AS actor_email
            FROM audit_logs al
            LEFT JOIN profiles p ON p.id = al.actor_id
            WHERE al.institution_id = ?
            ORDER BY al.created_at DESC
            LIMIT 40
            """,
            (admin.institution_id,),
        ).fetchall()

        eval_runs = conn.execute(
            """
            SELECT * FROM evaluation_runs
            WHERE institution_id = ?
            ORDER BY created_at DESC
            LIMIT 10
            """,
            (admin.institution_id,),
        ).fetchall()

    parsed_evals = []
    for er in eval_runs:
        item = dict(er)
        item["results"] = json.loads(item.pop("results_json"))
        parsed_evals.append(item)

    parsed_audits = []
    for a in audits:
        item = dict(a)
        item["details"] = json.loads(item.pop("details_json") or "{}")
        parsed_audits.append(item)

    return {
        "documents_by_status": [dict(r) for r in doc_stats],
        "queries": dict(query_stats) if query_stats else {"total_answers": 0, "grounded_count": 0, "abstained_count": 0},
        "audit_logs": parsed_audits,
        "evaluation_runs": parsed_evals,
    }


@router.post("/admin/evaluate")
def trigger_evaluation(admin: UserProfile = Depends(require_roles("admin"))):
    return run_evaluation_suite(institution_id=admin.institution_id, actor_id=admin.id)
