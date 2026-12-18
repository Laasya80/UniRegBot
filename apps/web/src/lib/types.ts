export type Role = "student" | "faculty" | "admin";

export type DocumentStatus =
  | "uploaded"
  | "extracted"
  | "in_review"
  | "approved"
  | "published"
  | "rejected"
  | "archived";

export interface UserProfile {
  id: string;
  email: string;
  full_name: string;
  institution_id: string;
  institution_code: string;
  institution_name: string;
  role: Role;
  programme: string | null;
  regulation_code: string | null;
  admission_batch: string | null;
}

export interface DemoAccount {
  email: string;
  full_name: string;
  role: Role;
  programme: string | null;
  regulation_code: string | null;
  admission_batch: string | null;
  institution_code: string;
  institution_short_name: string;
}

export interface CitationItem {
  document_id: string;
  document_title: string;
  regulation_code: string;
  programme: string;
  admission_batch: string;
  page_number: number;
  clause_ref: string | null;
  topic: string | null;
  quote: string;
  score: number;
  validated: boolean;
}

export interface AskResponse {
  session_id: string;
  message_id: string;
  verdict: "grounded" | "abstained";
  answer: string;
  abstention_reason: string | null;
  next_step: string | null;
  pending_draft_notice: string | null;
  citations: CitationItem[];
  scope: {
    institution: string;
    programme: string;
    regulation_code: string;
    admission_batch: string;
  };
}

export interface ChatSession {
  id: string;
  title: string;
  programme: string;
  regulation_code: string;
  admission_batch: string;
  created_at: string;
}

export interface ChatMessage {
  id: string;
  session_id: string;
  role: "user" | "assistant";
  content: string;
  verdict: "grounded" | "abstained" | null;
  abstention_reason: string | null;
  citations: CitationItem[];
  created_at: string;
}

export interface DocumentRecord {
  id: string;
  institution_id: string;
  title: string;
  programme: string;
  regulation_code: string;
  admission_batch: string;
  doc_type: string;
  checksum_sha256: string;
  page_count: number;
  chunk_count: number;
  status: DocumentStatus;
  version_label: string;
  review_notes: string | null;
  created_at: string;
  updated_at: string;
  published_at: string | null;
}

export interface DocumentPage {
  page_number: number;
  raw_text: string;
  char_count: number;
  has_tables: number;
}

export interface DocumentChunk {
  id: string;
  page_number: number;
  chunk_index: number;
  clause_ref: string | null;
  topic: string | null;
  content: string;
}

export interface SavedNote {
  id: string;
  document_id: string | null;
  document_title?: string | null;
  page_number: number | null;
  clause_ref: string | null;
  quote_text: string | null;
  note_text: string;
  created_at: string;
}

export interface PolicyRuleVersion {
  id: string;
  programme: string;
  regulation_code: string;
  admission_batch: string;
  version_label: string;
  source_document_id: string | null;
  source_document_title: string | null;
  source_page: number | null;
  is_active: number;
  rules: Record<string, unknown>;
}

export interface CalculatorProvenance {
  rule_version_id: string;
  version_label: string;
  programme: string;
  regulation_code: string;
  admission_batch: string;
  source_document_id: string | null;
  source_document_title: string | null;
  source_page: number | null;
}

export interface CalculatorResult {
  calculator: string;
  summary: string;
  eligibility?: string;
  eligible?: boolean;
  standing?: string;
  stage?: string;
  award_class?: string;
  metrics: Record<string, unknown>;
  steps: string[];
  provenance: CalculatorProvenance;
}

export interface EvaluationRun {
  id: string;
  total_cases: number;
  passed_cases: number;
  citation_precision: number;
  abstention_accuracy: number;
  results: Array<{
    id: string;
    name: string;
    expected_verdict: string;
    actual_verdict: string;
    citation_count: number;
    passed: boolean;
  }>;
  created_at: string;
}

export interface AuditLogItem {
  id: string;
  actor_name: string | null;
  actor_email: string | null;
  actor_role: string | null;
  action: string;
  resource_type: string;
  resource_id: string | null;
  details: Record<string, unknown>;
  created_at: string;
}

export interface AdminOverview {
  documents_by_status: Array<{
    status: string;
    count: number;
    pages: number;
    chunks: number;
  }>;
  queries: {
    total_answers: number;
    grounded_count: number;
    abstained_count: number;
  };
  audit_logs: AuditLogItem[];
  evaluation_runs: EvaluationRun[];
}
