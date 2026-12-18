from __future__ import annotations

import json
from fastapi import APIRouter, Depends, HTTPException

from ..db import get_connection, log_audit, new_id, utc_now
from ..models import AskRequest, AskResponse, CompareRequest, UserProfile
from ..retrieval import compare_regulations, retrieve_and_answer
from ..security import get_current_user, require_roles

router = APIRouter(prefix="/api/chat", tags=["chat"])


@router.get("/sessions")
def list_sessions(user: UserProfile = Depends(get_current_user)):
    with get_connection() as conn:
        rows = conn.execute(
            """
            SELECT * FROM chat_sessions
            WHERE user_id = ? AND institution_id = ?
            ORDER BY created_at DESC
            LIMIT 30
            """,
            (user.id, user.institution_id),
        ).fetchall()
    return {"sessions": [dict(r) for r in rows]}


@router.get("/sessions/{session_id}/messages")
def get_session_messages(session_id: str, user: UserProfile = Depends(get_current_user)):
    with get_connection() as conn:
        sess = conn.execute(
            "SELECT * FROM chat_sessions WHERE id = ? AND user_id = ? AND institution_id = ?",
            (session_id, user.id, user.institution_id),
        ).fetchone()
        if sess is None:
            raise HTTPException(status_code=404, detail="Session not found")
        rows = conn.execute(
            """
            SELECT id, session_id, role, content, verdict, abstention_reason, citations_json, created_at
            FROM chat_messages
            WHERE session_id = ? AND user_id = ?
            ORDER BY created_at ASC
            """,
            (session_id, user.id),
        ).fetchall()

    messages = []
    for r in rows:
        item = dict(r)
        item["citations"] = json.loads(item.pop("citations_json") or "[]")
        messages.append(item)
    return {"session": dict(sess), "messages": messages}


@router.post("/ask", response_model=AskResponse)
def ask_regulation(payload: AskRequest, user: UserProfile = Depends(get_current_user)):
    programme = payload.programme or user.programme or "B.Tech"
    regulation_code = payload.regulation_code or user.regulation_code or "R22"
    admission_batch = payload.admission_batch or user.admission_batch or "2023-2027"

    with get_connection() as conn:
        session_id = payload.session_id
        if session_id:
            sess = conn.execute(
                "SELECT id FROM chat_sessions WHERE id = ? AND user_id = ? AND institution_id = ?",
                (session_id, user.id, user.institution_id),
            ).fetchone()
            if sess is None:
                raise HTTPException(status_code=404, detail="Chat session not found")
        else:
            session_id = new_id()
            title = payload.question.strip()[:64]
            conn.execute(
                """
                INSERT INTO chat_sessions (
                    id, user_id, institution_id, title, programme, regulation_code, admission_batch, created_at
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
                """,
                (
                    session_id,
                    user.id,
                    user.institution_id,
                    title,
                    programme,
                    regulation_code,
                    admission_batch,
                    utc_now(),
                ),
            )

        now_user = utc_now()
        conn.execute(
            """
            INSERT INTO chat_messages (
                id, session_id, user_id, role, content, verdict, abstention_reason, citations_json, created_at
            ) VALUES (?, ?, ?, 'user', ?, NULL, NULL, '[]', ?)
            """,
            (new_id(), session_id, user.id, payload.question.strip(), now_user),
        )

    result = retrieve_and_answer(
        institution_id=user.institution_id,
        question=payload.question.strip(),
        programme=programme,
        regulation_code=regulation_code,
        admission_batch=admission_batch,
    )

    msg_id = new_id()
    now_asst = utc_now()
    with get_connection() as conn:
        conn.execute(
            """
            INSERT INTO chat_messages (
                id, session_id, user_id, role, content, verdict, abstention_reason, citations_json, created_at
            ) VALUES (?, ?, ?, 'assistant', ?, ?, ?, ?, ?)
            """,
            (
                msg_id,
                session_id,
                user.id,
                result["answer"],
                result["verdict"],
                result["abstention_reason"],
                json.dumps(result["citations"]),
                now_asst,
            ),
        )
        log_audit(
            conn,
            institution_id=user.institution_id,
            actor_id=user.id,
            actor_role=user.role,
            action="chat.ask",
            resource_type="chat_message",
            resource_id=msg_id,
            details={
                "verdict": result["verdict"],
                "citation_count": len(result["citations"]),
                "programme": programme,
                "regulation_code": regulation_code,
                "admission_batch": admission_batch,
            },
        )

    return AskResponse(
        session_id=session_id,
        message_id=msg_id,
        verdict=result["verdict"],
        answer=result["answer"],
        abstention_reason=result["abstention_reason"],
        next_step=result["next_step"],
        pending_draft_notice=result["pending_draft_notice"],
        citations=result["citations"],
        scope={
            "institution": user.institution_code,
            "programme": programme,
            "regulation_code": regulation_code,
            "admission_batch": admission_batch,
        },
    )


@router.post("/compare")
def compare_rules_endpoint(
    payload: CompareRequest,
    user: UserProfile = Depends(require_roles("faculty", "admin")),
):
    comparison = compare_regulations(
        institution_id=user.institution_id,
        topic=payload.topic.strip(),
        programme=payload.programme.strip(),
        left_regulation=payload.left_regulation.strip(),
        right_regulation=payload.right_regulation.strip(),
    )
    with get_connection() as conn:
        log_audit(
            conn,
            institution_id=user.institution_id,
            actor_id=user.id,
            actor_role=user.role,
            action="rules.compare",
            resource_type="comparison",
            details={
                "topic": payload.topic,
                "left": payload.left_regulation,
                "right": payload.right_regulation,
            },
        )
    return comparison
