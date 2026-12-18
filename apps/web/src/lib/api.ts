import type {
  AdminOverview,
  AskResponse,
  CalculatorResult,
  ChatMessage,
  ChatSession,
  DemoAccount,
  DocumentChunk,
  DocumentPage,
  DocumentRecord,
  DocumentStatus,
  EvaluationRun,
  PolicyRuleVersion,
  SavedNote,
  UserProfile,
} from "./types";

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(path, {
    ...init,
    credentials: "include",
    headers: {
      ...(init?.body instanceof FormData ? {} : { "Content-Type": "application/json" }),
      ...(init?.headers || {}),
    },
  });

  const contentType = res.headers.get("content-type") || "";
  const isJson = contentType.includes("application/json");

  if (!res.ok) {
    let message = `Request failed (${res.status})`;
    if (isJson) {
      try {
        const err = (await res.json()) as { detail?: string };
        if (err?.detail) message = err.detail;
      } catch {
        // ignore json parse failure
      }
    }
    throw new Error(message);
  }

  if (!isJson) {
    throw new Error(
      `Expected JSON from ${path} but received ${contentType || "non-JSON response"} (status ${res.status}).`
    );
  }
  return (await res.json()) as T;
}

export const api = {
  demoAccounts: () => request<{ accounts: DemoAccount[] }>("/api/auth/demo-accounts"),
  login: (email: string, password: string) =>
    request<{ token: string; user: UserProfile }>("/api/auth/login", {
      method: "POST",
      body: JSON.stringify({ email, password }),
    }),
  logout: () => request<{ ok: boolean }>("/api/auth/logout", { method: "POST" }),
  me: () => request<UserProfile>("/api/auth/me"),

  listDocuments: () => request<{ documents: DocumentRecord[] }>("/api/documents"),
  getDocument: (id: string) =>
    request<{ document: DocumentRecord; pages: DocumentPage[]; chunks: DocumentChunk[] }>(
      `/api/documents/${id}`
    ),
  uploadDocument: (formData: FormData) =>
    request<{ document: DocumentRecord }>("/api/documents/upload", {
      method: "POST",
      body: formData,
    }),
  transitionDocument: (id: string, target_status: DocumentStatus, review_notes?: string) =>
    request<{ document: DocumentRecord }>(`/api/documents/${id}/transition`, {
      method: "POST",
      body: JSON.stringify({ target_status, review_notes }),
    }),

  listSessions: () => request<{ sessions: ChatSession[] }>("/api/chat/sessions"),
  getSessionMessages: (sessionId: string) =>
    request<{ session: ChatSession; messages: ChatMessage[] }>(
      `/api/chat/sessions/${sessionId}/messages`
    ),
  ask: (payload: {
    question: string;
    programme: string;
    regulation_code: string;
    admission_batch: string;
    session_id?: string | null;
  }) =>
    request<AskResponse>("/api/chat/ask", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  compareRules: (payload: {
    topic: string;
    programme: string;
    left_regulation: string;
    right_regulation: string;
  }) =>
    request<{
      topic: string;
      programme: string;
      left: { regulation_code: string } & AskResponse;
      right: { regulation_code: string } & AskResponse;
    }>("/api/chat/compare", {
      method: "POST",
      body: JSON.stringify(payload),
    }),

  listRuleVersions: () =>
    request<{ rule_versions: PolicyRuleVersion[] }>("/api/calculators/rules"),
  runAttendanceCalc: (payload: Record<string, unknown>) =>
    request<CalculatorResult>("/api/calculators/attendance", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  runCreditsCalc: (payload: Record<string, unknown>) =>
    request<CalculatorResult>("/api/calculators/credits-backlogs", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  runPromotionCalc: (payload: Record<string, unknown>) =>
    request<CalculatorResult>("/api/calculators/promotion", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  runSgpaCalc: (payload: Record<string, unknown>) =>
    request<CalculatorResult>("/api/calculators/sgpa-cgpa", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  runGraduationCalc: (payload: Record<string, unknown>) =>
    request<CalculatorResult>("/api/calculators/graduation", {
      method: "POST",
      body: JSON.stringify(payload),
    }),

  listNotes: () => request<{ notes: SavedNote[] }>("/api/workspace/notes"),
  createNote: (payload: {
    document_id?: string | null;
    page_number?: number | null;
    clause_ref?: string | null;
    quote_text?: string | null;
    note_text: string;
  }) =>
    request<{ note: SavedNote }>("/api/workspace/notes", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  deleteNote: (id: string) =>
    request<{ ok: boolean }>(`/api/workspace/notes/${id}`, { method: "DELETE" }),

  adminOverview: () => request<AdminOverview>("/api/workspace/admin/overview"),
  runEvaluation: () => request<EvaluationRun>("/api/workspace/admin/evaluate", { method: "POST" }),
};
