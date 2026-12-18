from __future__ import annotations

from fastapi import APIRouter, Depends, HTTPException, Response, status

from ..db import get_connection, log_audit, new_id, utc_now
from ..models import InviteUserRequest, LoginRequest, UserProfile
from ..security import create_access_token, get_current_user, hash_password, require_roles, verify_password

router = APIRouter(prefix="/api/auth", tags=["auth"])


@router.get("/demo-accounts")
def list_demo_accounts():
    """Return seeded demo accounts (without credentials) for quick local role switching."""
    with get_connection() as conn:
        rows = conn.execute(
            """
            SELECT p.email, p.full_name, p.role, p.programme, p.regulation_code, p.admission_batch,
                   i.code AS institution_code, i.short_name AS institution_short_name
            FROM profiles p
            JOIN institutions i ON i.id = p.institution_id
            ORDER BY i.code, CASE p.role WHEN 'student' THEN 1 WHEN 'faculty' THEN 2 ELSE 3 END
            """
        ).fetchall()
    return {"accounts": [dict(r) for r in rows]}


@router.post("/login")
def login(payload: LoginRequest, response: Response):
    with get_connection() as conn:
        row = conn.execute(
            """
            SELECT p.*, i.code AS institution_code, i.name AS institution_name
            FROM profiles p
            JOIN institutions i ON i.id = p.institution_id
            WHERE lower(p.email) = lower(?)
            """,
            (payload.email.strip(),),
        ).fetchone()

        if row is None or not verify_password(payload.password, row["password_hash"]):
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="Invalid email or password",
            )

        token = create_access_token(
            {
                "sub": row["id"],
                "inst": row["institution_id"],
                "role": row["role"],
            }
        )
        log_audit(
            conn,
            institution_id=row["institution_id"],
            actor_id=row["id"],
            actor_role=row["role"],
            action="auth.login",
            resource_type="session",
            resource_id=row["id"],
            details={"email": row["email"]},
        )

    response.set_cookie(
        key="unireg_token",
        value=token,
        httponly=True,
        samesite="lax",
        max_age=86400 * 7,
    )
    profile = UserProfile(
        id=row["id"],
        email=row["email"],
        full_name=row["full_name"],
        institution_id=row["institution_id"],
        institution_code=row["institution_code"],
        institution_name=row["institution_name"],
        role=row["role"],
        programme=row["programme"],
        regulation_code=row["regulation_code"],
        admission_batch=row["admission_batch"],
    )
    return {"token": token, "user": profile}


@router.post("/logout")
def logout(response: Response):
    response.delete_cookie("unireg_token")
    return {"ok": True}


@router.get("/me", response_model=UserProfile)
def me(user: UserProfile = Depends(get_current_user)):
    return user


@router.post("/invite", status_code=status.HTTP_201_CREATED)
def invite_member(
    payload: InviteUserRequest,
    admin: UserProfile = Depends(require_roles("admin")),
):
    """Invitation-based user onboarding scoped strictly to the admin's own institution."""
    with get_connection() as conn:
        exists = conn.execute(
            "SELECT id FROM profiles WHERE lower(email) = lower(?)",
            (payload.email.strip(),),
        ).fetchone()
        if exists:
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail="An account with this email already exists",
            )

        uid = new_id()
        now = utc_now()
        conn.execute(
            """
            INSERT INTO profiles (
                id, email, password_hash, full_name, institution_id, role,
                programme, regulation_code, admission_batch, invited_by, created_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                uid,
                payload.email.strip().lower(),
                hash_password("unireg-demo-2026"),
                payload.full_name.strip(),
                admin.institution_id,
                payload.role,
                payload.programme,
                payload.regulation_code,
                payload.admission_batch,
                admin.id,
                now,
            ),
        )
        log_audit(
            conn,
            institution_id=admin.institution_id,
            actor_id=admin.id,
            actor_role=admin.role,
            action="auth.invite",
            resource_type="profile",
            resource_id=uid,
            details={"invited_email": payload.email, "role": payload.role},
        )
    return {
        "id": uid,
        "email": payload.email.strip().lower(),
        "institution_id": admin.institution_id,
        "role": payload.role,
    }
