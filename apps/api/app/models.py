from __future__ import annotations

from typing import Any, Literal
from pydantic import BaseModel, Field

Role = Literal["student", "faculty", "admin"]
DocumentStatus = Literal[
    "uploaded",
    "extracted",
    "in_review",
    "approved",
    "published",
    "rejected",
    "archived",
]


class LoginRequest(BaseModel):
    email: str
    password: str


class InviteUserRequest(BaseModel):
    email: str
    full_name: str
    role: Role
    programme: str | None = None
    regulation_code: str | None = None
    admission_batch: str | None = None


class UserProfile(BaseModel):
    id: str
    email: str
    full_name: str
    institution_id: str
    institution_code: str
    institution_name: str
    role: Role
    programme: str | None = None
    regulation_code: str | None = None
    admission_batch: str | None = None


class DocumentTransitionRequest(BaseModel):
    target_status: DocumentStatus
    review_notes: str | None = None


class DocumentRecord(BaseModel):
    id: str
    institution_id: str
    title: str
    programme: str
    regulation_code: str
    admission_batch: str
    doc_type: str
    checksum_sha256: str
    page_count: int
    chunk_count: int
    status: DocumentStatus
    version_label: str
    uploaded_by: str | None = None
    reviewed_by: str | None = None
    approved_by: str | None = None
    approved_at: str | None = None
    published_at: str | None = None
    review_notes: str | None = None
    created_at: str
    updated_at: str


class CitationItem(BaseModel):
    document_id: str
    document_title: str
    regulation_code: str
    programme: str
    admission_batch: str
    page_number: int
    clause_ref: str | None = None
    topic: str | None = None
    quote: str
    score: float
    validated: bool = True


class AskRequest(BaseModel):
    question: str = Field(..., min_length=3, max_length=1200)
    programme: str | None = None
    regulation_code: str | None = None
    admission_batch: str | None = None
    session_id: str | None = None


class AskResponse(BaseModel):
    session_id: str
    message_id: str
    verdict: Literal["grounded", "abstained"]
    answer: str
    abstention_reason: str | None = None
    next_step: str | None = None
    pending_draft_notice: str | None = None
    citations: list[CitationItem]
    scope: dict[str, str]


class CompareRequest(BaseModel):
    topic: str = Field(..., min_length=2, max_length=200)
    programme: str
    left_regulation: str
    right_regulation: str


class SavedNoteCreate(BaseModel):
    document_id: str | None = None
    page_number: int | None = None
    clause_ref: str | None = None
    quote_text: str | None = None
    note_text: str = Field(..., min_length=2, max_length=2000)


class AttendanceCalcRequest(BaseModel):
    rule_version_id: str | None = None
    programme: str = "B.Tech"
    regulation_code: str = "R22"
    admission_batch: str = "2023-2027"
    classes_held: int = Field(..., gt=0, le=5000)
    classes_attended: int = Field(..., ge=0, le=5000)
    medical_certificate: bool = False
    upcoming_classes: int = Field(0, ge=0, le=500)


class CreditsBacklogsCalcRequest(BaseModel):
    rule_version_id: str | None = None
    programme: str = "B.Tech"
    regulation_code: str = "R22"
    admission_batch: str = "2023-2027"
    registered_credits: str
    earned_credits: str
    active_backlogs: int = Field(..., ge=0, le=100)


class PromotionCalcRequest(BaseModel):
    rule_version_id: str | None = None
    programme: str = "B.Tech"
    regulation_code: str = "R22"
    admission_batch: str = "2023-2027"
    current_year: int = Field(..., ge=1, le=4)
    earned_credits: str
    required_cumulative_credits_upto_prev_year: str | None = None
    active_backlogs: int = Field(0, ge=0, le=100)


class CourseGradeItem(BaseModel):
    course_code: str = Field(..., min_length=1, max_length=40)
    credits: str
    grade_point: str


class SgpaCgpaCalcRequest(BaseModel):
    rule_version_id: str | None = None
    programme: str = "B.Tech"
    regulation_code: str = "R22"
    admission_batch: str = "2023-2027"
    courses: list[CourseGradeItem] = Field(..., min_length=1, max_length=40)
    prior_cgpa: str | None = None
    prior_credits: str | None = None


class GraduationCalcRequest(BaseModel):
    rule_version_id: str | None = None
    programme: str = "B.Tech"
    regulation_code: str = "R22"
    admission_batch: str = "2023-2027"
    total_earned_credits: str
    cgpa: str
    mandatory_non_credit_completed: bool = True
    active_backlogs: int = Field(0, ge=0, le=100)


class PolicyRuleVersionCreate(BaseModel):
    programme: str
    regulation_code: str
    admission_batch: str
    version_label: str
    source_document_id: str | None = None
    source_page: int | None = None
    rules_json: dict[str, Any]
    activate: bool = True
