"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  AlertTriangle,
  Bookmark,
  CheckCircle2,
  FileText,
  History,
  Send,
  Sparkles,
  Trash2,
} from "lucide-react";
import { api } from "@/lib/api";
import type {
  AskResponse,
  ChatMessage,
  ChatSession,
  CitationItem,
  SavedNote,
  UserProfile,
} from "@/lib/types";

interface AskWorkspaceProps {
  user: UserProfile;
  onInspectCitation: (docId: string, page: number, quote?: string) => void;
  refreshSignal: number;
}

const STARTER_QUESTIONS = [
  {
    label: "Attendance & condonation",
    question: "What is the minimum attendance and medical condonation fee?",
  },
  {
    label: "Year II to III promotion",
    question: "How many credits are required for promotion from Year II to Year III?",
  },
  {
    label: "Degree & CGPA rules",
    question: "What are the total credits and minimum CGPA for graduation?",
  },
  {
    label: "Draft circular test (abstains)",
    question: "Am I eligible for the 2026 mercy chance supplementary examination?",
  },
  {
    label: "Uncovered topic (abstains)",
    question: "What is the hostel curfew time and mess refund fee?",
  },
];

export function AskWorkspace({ user, onInspectCitation, refreshSignal }: AskWorkspaceProps) {
  const defaultProg = user.programme || "B.Tech";
  const defaultReg = user.regulation_code || "R22";
  const defaultBatch = user.admission_batch && user.admission_batch !== "ALL" ? user.admission_batch : "2023-2027";

  const [programme, setProgramme] = useState(defaultProg);
  const [regulation, setRegulation] = useState(defaultReg);
  const [batch, setBatch] = useState(defaultBatch);

  const [sessions, setSessions] = useState<ChatSession[]>([]);
  const [activeSessionId, setActiveSessionId] = useState<string | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [lastMeta, setLastMeta] = useState<Record<string, { next_step: string | null; pending_draft_notice: string | null }>>({});
  const [notes, setNotes] = useState<SavedNote[]>([]);
  const [question, setQuestion] = useState("");
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadSidebar = useCallback(async () => {
    try {
      const [sRes, nRes] = await Promise.all([api.listSessions(), api.listNotes()]);
      setSessions(sRes.sessions);
      setNotes(nRes.notes);
    } catch {
      // ignore transient error
    }
  }, []);

  useEffect(() => {
    let active = true;
    Promise.all([api.listSessions(), api.listNotes()])
      .then(([sRes, nRes]) => {
        if (!active) return;
        setSessions(sRes.sessions);
        setNotes(nRes.notes);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [refreshSignal]);

  const loadSession = async (sid: string) => {
    setActiveSessionId(sid);
    setError(null);
    const res = await api.getSessionMessages(sid);
    setMessages(res.messages);
  };

  const handleAsk = async (textToAsk: string) => {
    const trimmed = textToAsk.trim();
    if (!trimmed || sending) return;
    setSending(true);
    setError(null);

    const optimisticId = `temp-${crypto.randomUUID()}`;
    setMessages((prev) => [
      ...prev,
      {
        id: optimisticId,
        session_id: activeSessionId || "pending",
        role: "user",
        content: trimmed,
        verdict: null,
        abstention_reason: null,
        citations: [],
        created_at: new Date().toISOString(),
      },
    ]);
    setQuestion("");

    try {
      const res: AskResponse = await api.ask({
        question: trimmed,
        programme,
        regulation_code: regulation,
        admission_batch: batch,
        session_id: activeSessionId,
      });
      setActiveSessionId(res.session_id);
      setLastMeta((prev) => ({
        ...prev,
        [res.message_id]: {
          next_step: res.next_step,
          pending_draft_notice: res.pending_draft_notice,
        },
      }));
      setMessages((prev) => [
        ...prev,
        {
          id: res.message_id,
          session_id: res.session_id,
          role: "assistant",
          content: res.answer,
          verdict: res.verdict,
          abstention_reason: res.abstention_reason,
          citations: res.citations,
          created_at: new Date().toISOString(),
        },
      ]);
      loadSidebar();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to retrieve regulation evidence");
    } finally {
      setSending(false);
    }
  };

  const handleSaveCitationNote = async (cit: CitationItem) => {
    await api.createNote({
      document_id: cit.document_id,
      page_number: cit.page_number,
      clause_ref: cit.clause_ref,
      quote_text: cit.quote,
      note_text: `Verified ${cit.regulation_code} clause (${cit.clause_ref || `p.${cit.page_number}`})`,
    });
    loadSidebar();
  };

  const handleDeleteNote = async (id: string) => {
    await api.deleteNote(id);
    loadSidebar();
  };

  return (
    <div className="grid lg:grid-cols-12 gap-5 items-start">
      {/* Main Ask & Evidence Column */}
      <div className="lg:col-span-8 space-y-4">
        {/* Applicability Filter Bar */}
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-sm font-semibold text-[#0B172A]">
                Applicability Scope Filter
              </h2>
              <p className="text-xs text-slate-500">
                Retrieval is constrained to published PDFs matching your institution and cohort.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-[11px] font-mono font-medium px-2.5 py-1 rounded-md bg-slate-100 text-slate-700 border border-slate-200">
                {user.institution_code}
              </span>
              <select
                value={programme}
                onChange={(e) => setProgramme(e.target.value)}
                aria-label="Programme"
                className="text-xs bg-white border border-slate-300 rounded-lg px-2.5 py-1.5 text-slate-800 focus:outline-none focus:border-teal-700"
              >
                <option value="B.Tech">B.Tech</option>
                <option value="M.Tech">M.Tech</option>
              </select>
              <select
                value={regulation}
                onChange={(e) => setRegulation(e.target.value)}
                aria-label="Regulation"
                className="text-xs bg-white border border-slate-300 rounded-lg px-2.5 py-1.5 text-slate-800 focus:outline-none focus:border-teal-700"
              >
                <option value="R22">R22</option>
                <option value="R20">R20</option>
                <option value="R24">R24</option>
                <option value="R99">R99 (Unpublished test)</option>
              </select>
              <select
                value={batch}
                onChange={(e) => setBatch(e.target.value)}
                aria-label="Admission Batch"
                className="text-xs bg-white border border-slate-300 rounded-lg px-2.5 py-1.5 text-slate-800 focus:outline-none focus:border-teal-700"
              >
                <option value="2023-2027">2023-2027</option>
                <option value="2025-2027">2025-2027</option>
                <option value="ALL">ALL Batches</option>
              </select>
            </div>
          </div>
        </div>

        {/* Conversation Panel */}
        <div className="bg-white border border-slate-200 rounded-xl flex flex-col min-h-[480px]">
          <div className="px-4 py-3 border-b border-slate-200 flex items-center justify-between">
            <div className="flex items-center gap-2 text-xs font-medium text-slate-600">
              <Sparkles className="w-3.5 h-3.5 text-teal-700" />
              Source-Constrained Regulation Q&amp;A
            </div>
            {activeSessionId && (
              <button
                type="button"
                onClick={() => {
                  setActiveSessionId(null);
                  setMessages([]);
                }}
                className="text-xs text-teal-700 hover:underline font-medium"
              >
                New thread
              </button>
            )}
          </div>

          <div className="flex-1 p-5 space-y-4 overflow-y-auto max-h-[540px]">
            {messages.length === 0 ? (
              <div className="py-8 space-y-5">
                <div className="max-w-lg space-y-1.5">
                  <h3 className="text-sm font-semibold text-[#0B172A]">
                    Ask a regulation question to inspect verified evidence
                  </h3>
                  <p className="text-xs text-slate-500 leading-relaxed">
                    Answers surface only after verbatim quotation checks pass. Try asking about
                    attendance, promotion credits, graduation rules—or test an uncovered/draft
                    topic to see controlled abstention.
                  </p>
                </div>
                <div className="flex flex-wrap gap-2">
                  {STARTER_QUESTIONS.map((sq) => (
                    <button
                      key={sq.label}
                      type="button"
                      onClick={() => handleAsk(sq.question)}
                      className="text-left text-xs px-3 py-2 rounded-lg border border-slate-200 bg-slate-50/70 hover:bg-teal-50/50 hover:border-teal-300 text-slate-700 transition-colors"
                    >
                      {sq.label}
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              messages.map((msg) => {
                if (msg.role === "user") {
                  return (
                    <div key={msg.id} className="flex justify-end">
                      <div className="max-w-[82%] rounded-xl bg-[#0B172A] text-white px-4 py-2.5 text-sm leading-relaxed">
                        {msg.content}
                      </div>
                    </div>
                  );
                }

                const isAbstained = msg.verdict === "abstained";
                const meta = lastMeta[msg.id];
                return (
                  <div
                    key={msg.id}
                    className={`rounded-xl border p-4 space-y-3 ${
                      isAbstained
                        ? "border-amber-200 bg-amber-50/50"
                        : "border-slate-200 bg-slate-50/40"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      {isAbstained ? (
                        <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-amber-800 bg-amber-100/80 border border-amber-200 px-2.5 py-0.5 rounded-full">
                          <AlertTriangle className="w-3.5 h-3.5" />
                          Abstained · Controlled Uncertainty
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-teal-800 bg-teal-50 border border-teal-200 px-2.5 py-0.5 rounded-full">
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          Grounded · {msg.citations.length} Validated Citation
                          {msg.citations.length === 1 ? "" : "s"}
                        </span>
                      )}
                    </div>

                    <p className="text-sm text-[#0B172A] leading-relaxed whitespace-pre-line">
                      {msg.content}
                    </p>

                    {meta?.pending_draft_notice && (
                      <div className="text-xs text-amber-900 bg-white border border-amber-200 rounded-lg px-3 py-2">
                        {meta.pending_draft_notice}
                      </div>
                    )}

                    {msg.abstention_reason && (
                      <p className="text-xs text-slate-600">
                        <span className="font-medium text-slate-700">Reason:</span>{" "}
                        {msg.abstention_reason}
                      </p>
                    )}

                    {meta?.next_step && (
                      <p className="text-xs text-slate-500">
                        <span className="font-medium text-slate-600">Next step:</span>{" "}
                        {meta.next_step}
                      </p>
                    )}

                    {msg.citations.length > 0 && (
                      <div className="pt-2 border-t border-slate-200/80 space-y-2">
                        <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                          Inspectable Source Evidence
                        </div>
                        <div className="grid gap-2">
                          {msg.citations.map((cit, idx) => (
                            <div
                              key={`${cit.document_id}-${cit.page_number}-${idx}`}
                              className="bg-white border border-slate-200 rounded-lg p-3 space-y-2"
                            >
                              <div className="flex flex-wrap items-center justify-between gap-2">
                                <button
                                  type="button"
                                  onClick={() =>
                                    onInspectCitation(cit.document_id, cit.page_number, cit.quote)
                                  }
                                  className="inline-flex items-center gap-1.5 text-xs font-semibold text-teal-800 hover:text-teal-950 hover:underline"
                                >
                                  <FileText className="w-3.5 h-3.5" />
                                  {cit.document_title} · Page {cit.page_number}
                                  {cit.clause_ref ? ` · ${cit.clause_ref}` : ""}
                                </button>
                                <div className="flex items-center gap-2">
                                  <span className="text-[11px] font-mono text-slate-400">
                                    score {cit.score.toFixed(2)}
                                  </span>
                                  <button
                                    type="button"
                                    onClick={() => handleSaveCitationNote(cit)}
                                    className="text-[11px] font-medium text-slate-600 hover:text-[#0B172A] border border-slate-200 px-2 py-0.5 rounded"
                                  >
                                    Save quote
                                  </button>
                                </div>
                              </div>
                              <p className="text-xs text-slate-600 leading-relaxed border-l-2 border-teal-600/40 pl-2.5">
                                &ldquo;{cit.quote}&rdquo;
                              </p>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                );
              })
            )}
          </div>

          {error && (
            <div className="mx-4 mb-2 text-xs text-red-700 bg-red-50 border border-red-200 rounded-lg px-3 py-2">
              {error}
            </div>
          )}

          <form
            onSubmit={(e) => {
              e.preventDefault();
              handleAsk(question);
            }}
            className="p-3.5 border-t border-slate-200 bg-slate-50/50 flex items-center gap-2.5"
          >
            <input
              type="text"
              value={question}
              onChange={(e) => setQuestion(e.target.value)}
              placeholder={`Ask about ${programme} ${regulation} regulations...`}
              className="flex-1 bg-white border border-slate-300 rounded-lg px-3.5 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-teal-600/20 focus:border-teal-700"
            />
            <button
              type="submit"
              disabled={sending || question.trim().length < 3}
              className="inline-flex items-center gap-1.5 bg-[#0B172A] hover:bg-slate-800 disabled:opacity-50 text-white text-sm font-medium px-4 py-2 rounded-lg transition-colors"
            >
              {sending ? "Checking..." : "Ask"}
              <Send className="w-3.5 h-3.5" />
            </button>
          </form>
        </div>
      </div>

      {/* Sidebar: Recent Sessions & Saved Evidence Notes */}
      <div className="lg:col-span-4 space-y-4">
        <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-3">
          <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-slate-500">
            <History className="w-3.5 h-3.5" />
            Your Sessions
          </div>
          {sessions.length === 0 ? (
            <p className="text-xs text-slate-400">No questions asked yet.</p>
          ) : (
            <div className="space-y-1.5 max-h-52 overflow-y-auto">
              {sessions.map((s) => (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => loadSession(s.id)}
                  className={`w-full text-left px-3 py-2 rounded-lg border text-xs transition-colors ${
                    activeSessionId === s.id
                      ? "bg-teal-50/70 border-teal-300 text-[#0B172A]"
                      : "bg-slate-50/50 border-slate-200/80 hover:bg-slate-100/70 text-slate-700"
                  }`}
                >
                  <div className="font-medium truncate">{s.title}</div>
                  <div className="text-[11px] text-slate-400 mt-0.5">
                    {s.programme} · {s.regulation_code} · {s.admission_batch}
                  </div>
                </button>
              ))}
            </div>
          )}
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-3">
          <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-slate-500">
            <Bookmark className="w-3.5 h-3.5 text-teal-700" />
            Saved Evidence &amp; Notes
          </div>
          {notes.length === 0 ? (
            <p className="text-xs text-slate-400">
              Save a cited clause or PDF page note to keep it here.
            </p>
          ) : (
            <div className="space-y-2.5 max-h-80 overflow-y-auto">
              {notes.map((n) => (
                <div
                  key={n.id}
                  className="border border-slate-200 rounded-lg p-3 bg-slate-50/40 space-y-1.5"
                >
                  <div className="flex items-start justify-between gap-2">
                    <p className="text-xs font-medium text-[#0B172A]">{n.note_text}</p>
                    <button
                      type="button"
                      onClick={() => handleDeleteNote(n.id)}
                      className="text-slate-400 hover:text-red-600 shrink-0"
                      aria-label="Delete note"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                  {n.quote_text && (
                    <p className="text-[11px] text-slate-500 line-clamp-2 italic">
                      &ldquo;{n.quote_text}&rdquo;
                    </p>
                  )}
                  {n.document_id && n.page_number && (
                    <button
                      type="button"
                      onClick={() =>
                        onInspectCitation(n.document_id!, n.page_number!, n.quote_text || undefined)
                      }
                      className="text-[11px] font-medium text-teal-800 hover:underline"
                    >
                      Open {n.document_title || "PDF"} · Page {n.page_number}
                    </button>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
