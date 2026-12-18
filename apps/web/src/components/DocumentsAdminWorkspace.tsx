"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  Activity,
  CheckCircle2,
  Eye,
  FileUp,
  FlaskConical,
  ShieldAlert,
} from "lucide-react";
import { api } from "@/lib/api";
import type {
  AdminOverview,
  DocumentRecord,
  DocumentStatus,
  EvaluationRun,
  UserProfile,
} from "@/lib/types";

interface DocumentsAdminWorkspaceProps {
  user: UserProfile;
  onInspectDocument: (docId: string, page?: number) => void;
}

const STATUS_BADGE: Record<string, string> = {
  published: "bg-teal-50 text-teal-800 border-teal-200",
  approved: "bg-emerald-50 text-emerald-800 border-emerald-200",
  in_review: "bg-amber-50 text-amber-800 border-amber-200",
  extracted: "bg-sky-50 text-sky-800 border-sky-200",
  uploaded: "bg-slate-100 text-slate-700 border-slate-200",
  rejected: "bg-red-50 text-red-700 border-red-200",
  archived: "bg-slate-100 text-slate-500 border-slate-200",
};

export function DocumentsAdminWorkspace({
  user,
  onInspectDocument,
}: DocumentsAdminWorkspaceProps) {
  const [docs, setDocs] = useState<DocumentRecord[]>([]);
  const [overview, setOverview] = useState<AdminOverview | null>(null);
  const [latestEval, setLatestEval] = useState<EvaluationRun | null>(null);
  const [loading, setLoading] = useState(true);
  const [evalRunning, setEvalRunning] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Upload form state
  const [title, setTitle] = useState("");
  const [programme, setProgramme] = useState("B.Tech");
  const [regulation, setRegulation] = useState("R22");
  const [batch, setBatch] = useState("ALL");
  const [versionLabel, setVersionLabel] = useState("v1.0");
  const [file, setFile] = useState<File | null>(null);
  const [uploading, setUploading] = useState(false);
  const [uploadMsg, setUploadMsg] = useState<string | null>(null);

  const isAdmin = user.role === "admin";

  const refresh = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const dRes = await api.listDocuments();
      setDocs(dRes.documents);
      if (isAdmin) {
        const ov = await api.adminOverview();
        setOverview(ov);
        if (ov.evaluation_runs.length > 0) {
          setLatestEval(ov.evaluation_runs[0]);
        }
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load documents");
    } finally {
      setLoading(false);
    }
  }, [isAdmin]);

  useEffect(() => {
    let active = true;
    api
      .listDocuments()
      .then(async (dRes) => {
        if (!active) return;
        setDocs(dRes.documents);
        if (isAdmin) {
          const ov = await api.adminOverview();
          if (!active) return;
          setOverview(ov);
          if (ov.evaluation_runs.length > 0) {
            setLatestEval(ov.evaluation_runs[0]);
          }
        }
      })
      .catch((err) => {
        if (!active) return;
        setError(err instanceof Error ? err.message : "Failed to load documents");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [user.id, isAdmin]);

  const handleUpload = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!file || !title.trim()) return;
    setUploading(true);
    setUploadMsg(null);
    setError(null);
    try {
      const fd = new FormData();
      fd.append("file", file);
      fd.append("title", title.trim());
      fd.append("programme", programme);
      fd.append("regulation_code", regulation);
      fd.append("admission_batch", batch);
      fd.append("doc_type", "regulation");
      fd.append("version_label", versionLabel);
      const res = await api.uploadDocument(fd);
      setUploadMsg(
        `Ingested '${res.document.title}' (${res.document.page_count} pages, ${res.document.chunk_count} chunks) into 'in_review'.`
      );
      setTitle("");
      setFile(null);
      await refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Upload failed");
    } finally {
      setUploading(false);
    }
  };

  const handleTransition = async (docId: string, target: DocumentStatus) => {
    setError(null);
    try {
      await api.transitionDocument(docId, target, `Transitioned to ${target} via Admin Console`);
      await refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Transition failed");
    }
  };

  const handleRunEval = async () => {
    setEvalRunning(true);
    setError(null);
    try {
      const res = await api.runEvaluation();
      setLatestEval(res);
      await refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Evaluation run failed");
    } finally {
      setEvalRunning(false);
    }
  };

  return (
    <div className="space-y-5">
      {error && (
        <div className="text-xs text-red-700 bg-red-50 border border-red-200 rounded-lg px-3.5 py-2.5">
          {error}
        </div>
      )}

      {/* Governed PDF Library */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-semibold text-[#0B172A]">
              {isAdmin ? "Governed Regulation Pipeline" : "Published Policy Documents"}
            </h2>
            <p className="text-xs text-slate-500">
              {isAdmin
                ? "Unapproved or draft PDFs remain isolated from student/faculty retrieval until published."
                : "Approved and published PDFs scoped to your institution."}
            </p>
          </div>
          <span className="text-xs text-slate-500 tabular-nums">
            {docs.length} document{docs.length === 1 ? "" : "s"}
          </span>
        </div>

        {loading ? (
          <div className="p-6 text-xs text-slate-500">Loading document registry...</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-slate-50/80 border-b border-slate-200 text-slate-500">
                  <th className="py-2.5 px-4 font-medium">Document</th>
                  <th className="py-2.5 px-4 font-medium">Scope</th>
                  <th className="py-2.5 px-4 font-medium">Provenance</th>
                  <th className="py-2.5 px-4 font-medium">Status</th>
                  <th className="py-2.5 px-4 font-medium text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {docs.map((d) => (
                  <tr key={d.id} className="hover:bg-slate-50/60">
                    <td className="py-3 px-4">
                      <div className="font-medium text-[#0B172A]">{d.title}</div>
                      <div className="text-[11px] text-slate-400 font-mono">
                        {d.version_label} · {d.checksum_sha256.slice(0, 12)}…
                      </div>
                    </td>
                    <td className="py-3 px-4 text-slate-600">
                      {d.programme} · {d.regulation_code} · {d.admission_batch}
                    </td>
                    <td className="py-3 px-4 text-slate-600 tabular-nums">
                      {d.page_count} pages · {d.chunk_count} chunks
                    </td>
                    <td className="py-3 px-4">
                      <span
                        className={`inline-block text-[11px] font-medium px-2 py-0.5 rounded-full border ${
                          STATUS_BADGE[d.status] || STATUS_BADGE.uploaded
                        }`}
                      >
                        {d.status}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-right space-x-1.5 whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => onInspectDocument(d.id, 1)}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 font-medium"
                      >
                        <Eye className="w-3 h-3" />
                        Inspect
                      </button>
                      {isAdmin && (d.status === "in_review" || d.status === "approved") && (
                        <button
                          type="button"
                          onClick={() => handleTransition(d.id, "published")}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-teal-700 hover:bg-teal-800 text-white font-medium"
                        >
                          Publish
                        </button>
                      )}
                      {isAdmin && d.status === "in_review" && (
                        <button
                          type="button"
                          onClick={() => handleTransition(d.id, "rejected")}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-red-200 text-red-700 hover:bg-red-50 font-medium"
                        >
                          Reject
                        </button>
                      )}
                      {isAdmin && d.status === "published" && (
                        <button
                          type="button"
                          onClick={() => handleTransition(d.id, "archived")}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-slate-200 text-slate-600 hover:bg-slate-50 font-medium"
                        >
                          Archive
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Admin-only Upload, Evaluation & Audit Operations */}
      {isAdmin && (
        <div className="grid lg:grid-cols-12 gap-5 items-start">
          {/* Upload Private PDF */}
          <form
            onSubmit={handleUpload}
            className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-5 space-y-3.5"
          >
            <div className="flex items-center gap-2 text-sm font-semibold text-[#0B172A]">
              <FileUp className="w-4 h-4 text-teal-700" />
              Ingest New Regulation PDF
            </div>
            <p className="text-xs text-slate-500">
              Computes SHA-256 checksum, extracts page-level text, and enters{" "}
              <code className="font-mono">in_review</code> state before publication.
            </p>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Document Title
              </label>
              <input
                type="text"
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g., R22 Supplementary Exam Circular"
                className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg"
              />
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Programme</label>
                <input
                  type="text"
                  value={programme}
                  onChange={(e) => setProgramme(e.target.value)}
                  className="w-full px-3 py-1.5 text-xs border border-slate-300 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Regulation</label>
                <input
                  type="text"
                  value={regulation}
                  onChange={(e) => setRegulation(e.target.value)}
                  className="w-full px-3 py-1.5 text-xs border border-slate-300 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Batch</label>
                <input
                  type="text"
                  value={batch}
                  onChange={(e) => setBatch(e.target.value)}
                  className="w-full px-3 py-1.5 text-xs border border-slate-300 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Version</label>
                <input
                  type="text"
                  value={versionLabel}
                  onChange={(e) => setVersionLabel(e.target.value)}
                  className="w-full px-3 py-1.5 text-xs border border-slate-300 rounded-lg"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">PDF File</label>
              <input
                type="file"
                accept="application/pdf"
                required
                onChange={(e) => setFile(e.target.files?.[0] || null)}
                className="w-full text-xs text-slate-600 file:mr-3 file:py-1.5 file:px-3 file:rounded-md file:border file:border-slate-300 file:text-xs file:font-medium file:bg-slate-50"
              />
            </div>

            {uploadMsg && (
              <div className="text-xs text-teal-800 bg-teal-50 border border-teal-200 rounded-lg px-3 py-2">
                {uploadMsg}
              </div>
            )}

            <button
              type="submit"
              disabled={uploading || !file}
              className="w-full py-2 px-3 rounded-lg bg-[#0B172A] hover:bg-slate-800 disabled:opacity-50 text-white text-xs font-medium"
            >
              {uploading ? "Extracting & Indexing..." : "Upload & Extract to Review Queue"}
            </button>
          </form>

          {/* Evaluation & Audit Panel */}
          <div className="lg:col-span-7 space-y-5">
            <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="text-sm font-semibold text-[#0B172A] flex items-center gap-2">
                    <FlaskConical className="w-4 h-4 text-teal-700" />
                    Retrieval &amp; Abstention Evaluation Suite
                  </h3>
                  <p className="text-xs text-slate-500">
                    Measures citation validity and controlled abstention on local test cases.
                  </p>
                </div>
                <button
                  type="button"
                  disabled={evalRunning}
                  onClick={handleRunEval}
                  className="px-3.5 py-1.5 rounded-lg bg-teal-700 hover:bg-teal-800 disabled:opacity-50 text-white text-xs font-medium"
                >
                  {evalRunning ? "Running..." : "Run Evaluation"}
                </button>
              </div>

              {latestEval ? (
                <div className="space-y-3">
                  <div className="grid grid-cols-3 gap-2.5 text-center">
                    <div className="rounded-lg border border-slate-200 bg-slate-50/60 p-2.5">
                      <div className="text-[11px] text-slate-500">Cases Passed</div>
                      <div className="text-base font-semibold text-[#0B172A] tabular-nums">
                        {latestEval.passed_cases} / {latestEval.total_cases}
                      </div>
                    </div>
                    <div className="rounded-lg border border-slate-200 bg-slate-50/60 p-2.5">
                      <div className="text-[11px] text-slate-500">Citation Precision</div>
                      <div className="text-base font-semibold text-teal-800 tabular-nums">
                        {Math.round(latestEval.citation_precision * 100)}%
                      </div>
                    </div>
                    <div className="rounded-lg border border-slate-200 bg-slate-50/60 p-2.5">
                      <div className="text-[11px] text-slate-500">Abstention Accuracy</div>
                      <div className="text-base font-semibold text-teal-800 tabular-nums">
                        {Math.round(latestEval.abstention_accuracy * 100)}%
                      </div>
                    </div>
                  </div>
                  <div className="space-y-1.5">
                    {latestEval.results.map((r) => (
                      <div
                        key={r.id}
                        className="flex items-center justify-between text-xs border border-slate-200/80 rounded-lg px-3 py-2"
                      >
                        <span className="font-medium text-slate-700">{r.name}</span>
                        <span
                          className={`inline-flex items-center gap-1 font-medium ${
                            r.passed ? "text-teal-700" : "text-red-700"
                          }`}
                        >
                          {r.passed ? (
                            <CheckCircle2 className="w-3.5 h-3.5" />
                          ) : (
                            <ShieldAlert className="w-3.5 h-3.5" />
                          )}
                          {r.actual_verdict} ({r.citation_count} cites)
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              ) : (
                <p className="text-xs text-slate-400">
                  No evaluation run recorded yet. Click Run Evaluation to verify pipeline integrity.
                </p>
              )}
            </div>

            {overview && (
              <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-semibold text-[#0B172A] flex items-center gap-2">
                    <Activity className="w-4 h-4 text-teal-700" />
                    Institution Usage &amp; Audit Trail
                  </h3>
                  <span className="text-[11px] text-slate-500 tabular-nums">
                    {overview.queries.total_answers || 0} answers ({overview.queries.grounded_count || 0} grounded ·{" "}
                    {overview.queries.abstained_count || 0} abstained)
                  </span>
                </div>
                <div className="max-h-56 overflow-y-auto divide-y divide-slate-100 border border-slate-200/80 rounded-lg">
                  {overview.audit_logs.map((log) => (
                    <div key={log.id} className="px-3 py-2 text-xs flex items-center justify-between gap-2">
                      <div className="min-w-0">
                        <span className="font-mono font-medium text-[#0B172A]">{log.action}</span>
                        <span className="text-slate-500 ml-2">
                          by {log.actor_email || "system"} ({log.actor_role || "system"})
                        </span>
                      </div>
                      <span className="text-[11px] text-slate-400 shrink-0 tabular-nums">
                        {new Date(log.created_at).toLocaleTimeString()}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
