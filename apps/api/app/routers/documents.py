from __future__ import annotations

from pathlib import Path

from fastapi import APIRouter, Depends, File, Form, HTTPException, Response, UploadFile, status

from ..db import get_connection, log_audit, utc_now
from ..ingestion import ingest_pdf_document, render_pdf_page_png
from ..models import DocumentTransitionRequest, UserProfile
from ..security import get_current_user, require_roles

router = APIRouter(prefix="/api/documents", tags=["documents"])

ALLOWED_TRANSITIONS: dict[str, set[str]] = {
    "uploaded": {"extracted", "in_review", "rejected"},
    "extracted": {"in_review", "rejected"},
    "in_review": {"approved", "published", "rejected"},
    "approved": {"published", "archived", "in_review"},
    "published": {"archived"},
    "rejected": {"in_review", "archived"},
    "archived": {"published"},
}


@router.get("")
def list_documents(
    status_filter: str | None = None,
    user: UserProfile = Depends(get_current_user),
):
    with get_connection() as conn:
        if user.role == "admin":
            if status_filter:
                rows = conn.execute(
                    """
                    SELECT * FROM documents
                    WHERE institution_id = ? AND status = ?
                    ORDER BY updated_at DESC
                    """,
                    (user.institution_id, status_filter),
                ).fetchall()
            else:
                rows = conn.execute(
                    """
                    SELECT * FROM documents
                    WHERE institution_id = ?
                    ORDER BY CASE status WHEN 'in_review' THEN 0 WHEN 'approved' THEN 1 WHEN 'published' THEN 2 ELSE 3 END, updated_at DESC
                    """,
                    (user.institution_id,),
                ).fetchall()
        else:
            # Students and faculty only see published documents in their institution
            rows = conn.execute(
                """
                SELECT * FROM documents
                WHERE institution_id = ? AND status = 'published'
                ORDER BY regulation_code DESC, updated_at DESC
                """,
                (user.institution_id,),
            ).fetchall()

    return {"documents": [dict(r) for r in rows]}


@router.post("/upload", status_code=status.HTTP_201_CREATED)
async def upload_document(
    file: UploadFile = File(...),
    title: str = Form(...),
    programme: str = Form("B.Tech"),
    regulation_code: str = Form("R22"),
    admission_batch: str = Form("ALL"),
    doc_type: str = Form("regulation"),
    version_label: str = Form("v1.0"),
    review_notes: str | None = Form(default=None),
    admin: UserProfile = Depends(require_roles("admin")),
):
    if not file.filename or not file.filename.lower().endswith(".pdf"):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Only PDF files are accepted",
        )
    pdf_bytes = await file.read()
    if len(pdf_bytes) < 32 or not pdf_bytes.startswith(b"%PDF"):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="File is not a valid PDF binary",
        )

    try:
        doc = ingest_pdf_document(
            institution_id=admin.institution_id,
            title=title.strip(),
            programme=programme.strip(),
            regulation_code=regulation_code.strip(),
            admission_batch=admission_batch.strip(),
            doc_type=doc_type.strip(),
            version_label=version_label.strip(),
            pdf_bytes=pdf_bytes,
            uploaded_by=admin.id,
            initial_status="in_review",
            review_notes=review_notes,
        )
    except ValueError as exc:
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail=str(exc)) from exc

    return {"document": doc}


def _get_authorized_document(doc_id: str, user: UserProfile) -> dict:
    with get_connection() as conn:
        row = conn.execute(
            "SELECT * FROM documents WHERE id = ? AND institution_id = ?",
            (doc_id, user.institution_id),
        ).fetchone()
    if row is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Document not found in your institution",
        )
    doc = dict(row)
    if user.role != "admin" and doc["status"] != "published":
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Unapproved or draft documents are restricted to administrators",
        )
    return doc


@router.get("/{doc_id}")
def get_document_details(doc_id: str, user: UserProfile = Depends(get_current_user)):
    doc = _get_authorized_document(doc_id, user)
    with get_connection() as conn:
        pages = conn.execute(
            """
            SELECT page_number, raw_text, char_count, has_tables
            FROM document_pages
            WHERE document_id = ?
            ORDER BY page_number ASC
            """,
            (doc_id,),
        ).fetchall()
        chunks = conn.execute(
            """
            SELECT id, page_number, chunk_index, clause_ref, topic, content
            FROM document_chunks
            WHERE document_id = ?
            ORDER BY page_number ASC, chunk_index ASC
            """,
            (doc_id,),
        ).fetchall()
    return {
        "document": doc,
        "pages": [dict(p) for p in pages],
        "chunks": [dict(c) for c in chunks],
    }


@router.post("/{doc_id}/transition")
def transition_document(
    doc_id: str,
    payload: DocumentTransitionRequest,
    admin: UserProfile = Depends(require_roles("admin")),
):
    with get_connection() as conn:
        row = conn.execute(
            "SELECT * FROM documents WHERE id = ? AND institution_id = ?",
            (doc_id, admin.institution_id),
        ).fetchone()
        if row is None:
            raise HTTPException(status_code=404, detail="Document not found")

        current_status = row["status"]
        target = payload.target_status
        if target not in ALLOWED_TRANSITIONS.get(current_status, set()):
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=f"Invalid lifecycle transition from '{current_status}' to '{target}'",
            )

        now = utc_now()
        approved_by = admin.id if target in ("approved", "published") else row["approved_by"]
        approved_at = now if target in ("approved", "published") and not row["approved_at"] else row["approved_at"]
        published_at = now if target == "published" else row["published_at"]

        conn.execute(
            """
            UPDATE documents
            SET status = ?, reviewed_by = ?, approved_by = ?, approved_at = ?,
                published_at = ?, review_notes = COALESCE(?, review_notes), updated_at = ?
            WHERE id = ?
            """,
            (
                target,
                admin.id,
                approved_by,
                approved_at,
                published_at,
                payload.review_notes,
                now,
                doc_id,
            ),
        )
        log_audit(
            conn,
            institution_id=admin.institution_id,
            actor_id=admin.id,
            actor_role=admin.role,
            action=f"document.transition.{target}",
            resource_type="document",
            resource_id=doc_id,
            details={"from": current_status, "to": target, "notes": payload.review_notes},
        )
        updated = conn.execute("SELECT * FROM documents WHERE id = ?", (doc_id,)).fetchone()
    return {"document": dict(updated)}


@router.get("/{doc_id}/file")
def download_pdf_file(doc_id: str, user: UserProfile = Depends(get_current_user)):
    doc = _get_authorized_document(doc_id, user)
    pdf_path = Path(doc["storage_path"])
    if not pdf_path.exists():
        raise HTTPException(status_code=404, detail="PDF file missing on disk")
    return Response(
        content=pdf_path.read_bytes(),
        media_type="application/pdf",
        headers={"Content-Disposition": f'inline; filename="{doc["title"]}.pdf"'},
    )


@router.get("/{doc_id}/pages/{page_number}/image")
def get_pdf_page_image(
    doc_id: str,
    page_number: int,
    user: UserProfile = Depends(get_current_user),
):
    doc = _get_authorized_document(doc_id, user)
    try:
        png = render_pdf_page_png(doc["storage_path"], page_number)
    except IndexError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc
    except FileNotFoundError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc
    return Response(content=png, media_type="image/png")
