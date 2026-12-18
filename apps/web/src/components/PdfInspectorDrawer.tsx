"use client";

import React, { useEffect, useState } from "react";
import { BookmarkPlus, ChevronLeft, ChevronRight, ExternalLink, FileText, X } from "lucide-react";
import { api } from "@/lib/api";
import type { DocumentPage, DocumentRecord } from "@/lib/types";

interface PdfInspectorDrawerProps {
  documentId: string | null;
  initialPage?: number;
  highlightQuote?: string | null;
  onClose: () => void;
  onNoteSaved?: () => void;
}

export function PdfInspectorDrawer({
  documentId,
  initialPage = 1,
  highlightQuote,
  onClose,
  onNoteSaved,
}: PdfInspectorDrawerProps) {
  const [doc, setDoc] = useState<DocumentRecord | null>(null);
  const [pages, setPages] = useState<DocumentPage[]>([]);
  const [currentPage, setCurrentPage] = useState(initialPage);
  const [error, setError] = useState<string | null>(null);
  const [noteInput, setNoteInput] = useState("");
  const [savingNote, setSavingNote] = useState(false);
  const [noteSavedToast, setNoteSavedToast] = useState(false);

  useEffect(() => {
    if (!documentId) return;
    let active = true;
    api
      .getDocument(documentId)
      .then((res) => {
        if (!active) return;
        setDoc(res.document);
        setPages(res.pages);
        setError(null);
      })
      .catch((err) => {
        if (!active) return;
        setError(err instanceof Error ? err.message : "Failed to load document");
      });
    return () => {
      active = false;
    };
  }, [documentId]);

  if (!documentId) return null;
  const loading = doc?.id !== documentId && !error;

  const pageData = pages.find((p) => p.page_number === currentPage);
  const totalPages = doc?.page_count || pages.length || 1;

  const handleSaveNote = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!noteInput.trim()) return;
    setSavingNote(true);
    try {
      await api.createNote({
        document_id: documentId,
        page_number: currentPage,
        clause_ref: `Page ${currentPage}`,
        quote_text: highlightQuote || pageData?.raw_text.slice(0, 220) || null,
        note_text: noteInput.trim(),
      });
      setNoteInput("");
      setNoteSavedToast(true);
      setTimeout(() => setNoteSavedToast(false), 2500);
      onNoteSaved?.();
    } finally {
      setSavingNote(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/35 backdrop-blur-[1px] flex justify-end">
      <div className="w-full max-w-5xl bg-white h-full border-l border-slate-200 flex flex-col shadow-xl">
        <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between gap-4 bg-slate-50/70">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <FileText className="w-4 h-4 text-teal-700 shrink-0" />
              <h3 className="text-sm font-semibold text-[#0B172A] truncate">
                {doc?.title || "Loading PDF..."}
              </h3>
              {doc && (
                <span className="text-[11px] font-medium px-2 py-0.5 rounded-full bg-slate-100 text-slate-700 border border-slate-200">
                  {doc.regulation_code} · {doc.status}
                </span>
              )}
            </div>
            {doc && (
              <p className="text-[11px] text-slate-500 mt-0.5 font-mono truncate">
                SHA-256: {doc.checksum_sha256.slice(0, 16)}… · {doc.page_count} pages · {doc.chunk_count} chunks
              </p>
            )}
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <a
              href={`/api/documents/${documentId}/file`}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-700 hover:text-[#0B172A] border border-slate-200 bg-white px-2.5 py-1.5 rounded-lg"
            >
              Raw PDF
              <ExternalLink className="w-3.5 h-3.5" />
            </a>
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 rounded-lg text-slate-500 hover:text-slate-800 hover:bg-slate-200/60"
              aria-label="Close PDF inspector"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {loading ? (
          <div className="flex-1 flex items-center justify-center text-sm text-slate-500">
            Loading page provenance...
          </div>
        ) : error ? (
          <div className="m-6 p-4 rounded-lg bg-red-50 border border-red-200 text-sm text-red-700">
            {error}
          </div>
        ) : (
          <div className="flex-1 min-h-0 grid lg:grid-cols-12">
            {/* Rendered PDF page preview */}
            <div className="lg:col-span-8 bg-slate-100/80 border-b lg:border-b-0 lg:border-r border-slate-200 flex flex-col min-h-0">
              <div className="px-4 py-2.5 border-b border-slate-200 bg-white flex items-center justify-between">
                <span className="text-xs font-medium text-slate-600 tabular-nums">
                  Page {currentPage} of {totalPages}
                </span>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    disabled={currentPage <= 1}
                    onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                    className="p-1 rounded border border-slate-200 bg-white disabled:opacity-40 hover:bg-slate-50"
                  >
                    <ChevronLeft className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    disabled={currentPage >= totalPages}
                    onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                    className="p-1 rounded border border-slate-200 bg-white disabled:opacity-40 hover:bg-slate-50"
                  >
                    <ChevronRight className="w-4 h-4" />
                  </button>
                </div>
              </div>
              <div className="flex-1 overflow-auto p-4 flex justify-center items-start">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={`/api/documents/${documentId}/pages/${currentPage}/image`}
                  alt={`PDF page ${currentPage}`}
                  className="max-w-full h-auto rounded border border-slate-300 bg-white shadow-sm"
                />
              </div>
            </div>

            {/* Citation context & evidence note saver */}
            <div className="lg:col-span-4 flex flex-col min-h-0 bg-white">
              <div className="flex-1 overflow-auto p-4 space-y-4">
                {highlightQuote && (
                  <div className="rounded-lg border border-teal-200 bg-teal-50/70 p-3 space-y-1">
                    <div className="text-[11px] font-semibold uppercase tracking-wider text-teal-800">
                      Cited Excerpt
                    </div>
                    <p className="text-xs text-slate-800 leading-relaxed">
                      &ldquo;{highlightQuote}&rdquo;
                    </p>
                  </div>
                )}

                {doc && (
                  <div className="rounded-lg border border-slate-200 bg-slate-50/50 p-3 space-y-1.5 text-xs">
                    <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                      Document Scope
                    </div>
                    <div className="text-slate-700">
                      {doc.programme} · {doc.regulation_code} · {doc.admission_batch}
                    </div>
                    <div className="text-[11px] text-slate-500">
                      Viewing page {currentPage} of {totalPages}
                    </div>
                  </div>
                )}
              </div>

              <form
                onSubmit={handleSaveNote}
                className="p-4 border-t border-slate-200 bg-slate-50/70 space-y-2.5"
              >
                <div className="flex items-center justify-between">
                  <label className="text-xs font-medium text-slate-700 flex items-center gap-1.5">
                    <BookmarkPlus className="w-3.5 h-3.5 text-teal-700" />
                    Save Evidence Note (Page {currentPage})
                  </label>
                  {noteSavedToast && (
                    <span className="text-[11px] font-medium text-teal-700">Saved</span>
                  )}
                </div>
                <textarea
                  rows={2}
                  value={noteInput}
                  onChange={(e) => setNoteInput(e.target.value)}
                  placeholder="Add an advisory or personal note anchored to this page..."
                  className="w-full text-xs bg-white border border-slate-300 rounded-lg p-2.5 focus:outline-none focus:ring-2 focus:ring-teal-600/20 focus:border-teal-700"
                />
                <button
                  type="submit"
                  disabled={savingNote || !noteInput.trim()}
                  className="w-full py-2 px-3 rounded-lg bg-[#0B172A] hover:bg-slate-800 disabled:opacity-50 text-white text-xs font-medium"
                >
                  {savingNote ? "Saving..." : "Save Evidence Note"}
                </button>
              </form>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
