"use client";

import React, { useState } from "react";
import { AlertTriangle, CheckCircle2, FileText, GitCompare } from "lucide-react";
import { api } from "@/lib/api";
import type { AskResponse } from "@/lib/types";

interface CompareRulesWorkspaceProps {
  onInspectCitation: (docId: string, page: number, quote?: string) => void;
}

const PRESET_TOPICS = [
  "attendance and condonation fee",
  "Year II to Year III promotion credits",
  "graduation credits and CGPA",
  "CIE and SEE evaluation",
];

export function CompareRulesWorkspace({ onInspectCitation }: CompareRulesWorkspaceProps) {
  const [topic, setTopic] = useState("attendance and condonation fee");
  const [programme, setProgramme] = useState("B.Tech");
  const [leftReg, setLeftReg] = useState("R20");
  const [rightReg, setRightReg] = useState("R22");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [comparison, setComparison] = useState<{
    topic: string;
    programme: string;
    left: { regulation_code: string } & AskResponse;
    right: { regulation_code: string } & AskResponse;
  } | null>(null);

  const runCompare = async (selectedTopic?: string) => {
    const queryTopic = (selectedTopic ?? topic).trim();
    if (!queryTopic) return;
    setTopic(queryTopic);
    setLoading(true);
    setError(null);
    try {
      const res = await api.compareRules({
        topic: queryTopic,
        programme,
        left_regulation: leftReg,
        right_regulation: rightReg,
      });
      setComparison(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to compare regulations");
    } finally {
      setLoading(false);
    }
  };

  const renderSide = (side: { regulation_code: string } & AskResponse) => {
    const isAbstained = side.verdict === "abstained";
    return (
      <div
        className={`rounded-xl border p-5 space-y-3 bg-white ${
          isAbstained ? "border-amber-200" : "border-slate-200"
        }`}
      >
        <div className="flex items-center justify-between gap-2 pb-2.5 border-b border-slate-100">
          <span className="text-sm font-semibold text-[#0B172A]">
            {programme} · {side.regulation_code}
          </span>
          {isAbstained ? (
            <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-amber-800 bg-amber-50 border border-amber-200 px-2.5 py-0.5 rounded-full">
              <AlertTriangle className="w-3 h-3" />
              Abstained
            </span>
          ) : (
            <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-teal-800 bg-teal-50 border border-teal-200 px-2.5 py-0.5 rounded-full">
              <CheckCircle2 className="w-3 h-3" />
              {side.citations.length} Citation{side.citations.length === 1 ? "" : "s"}
            </span>
          )}
        </div>

        {side.citations.length === 0 ? (
          <p className="text-xs text-slate-500 leading-relaxed">{side.answer}</p>
        ) : (
          <div className="space-y-2.5">
            {side.citations.map((c, idx) => (
              <div
                key={`${c.document_id}-${c.page_number}-${idx}`}
                className="rounded-lg border border-slate-200/90 bg-slate-50/50 p-3 space-y-1.5"
              >
                <button
                  type="button"
                  onClick={() => onInspectCitation(c.document_id, c.page_number, c.quote)}
                  className="inline-flex items-center gap-1.5 text-xs font-semibold text-teal-800 hover:underline"
                >
                  <FileText className="w-3.5 h-3.5" />
                  {c.document_title} · p.{c.page_number}
                  {c.clause_ref ? ` · ${c.clause_ref}` : ""}
                </button>
                <p className="text-xs text-slate-700 leading-relaxed">&ldquo;{c.quote}&rdquo;</p>
              </div>
            ))}
          </div>
        )}
      </div>
    );
  };

  return (
    <div className="space-y-4">
      <form
        onSubmit={(e) => {
          e.preventDefault();
          runCompare();
        }}
        className="bg-white border border-slate-200 rounded-xl p-4 space-y-3"
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-sm font-semibold text-[#0B172A] flex items-center gap-2">
              <GitCompare className="w-4 h-4 text-teal-700" />
              Side-by-Side Regulation Comparison
            </h2>
            <p className="text-xs text-slate-500">
              Compare verified clauses across regulation cohorts using identical topic retrieval.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <select
              value={programme}
              onChange={(e) => setProgramme(e.target.value)}
              className="text-xs bg-white border border-slate-300 rounded-lg px-2.5 py-1.5"
            >
              <option value="B.Tech">B.Tech</option>
              <option value="M.Tech">M.Tech</option>
            </select>
            <select
              value={leftReg}
              onChange={(e) => setLeftReg(e.target.value)}
              className="text-xs bg-white border border-slate-300 rounded-lg px-2.5 py-1.5"
            >
              <option value="R20">R20</option>
              <option value="R22">R22</option>
              <option value="R24">R24</option>
            </select>
            <span className="text-xs text-slate-400">vs</span>
            <select
              value={rightReg}
              onChange={(e) => setRightReg(e.target.value)}
              className="text-xs bg-white border border-slate-300 rounded-lg px-2.5 py-1.5"
            >
              <option value="R22">R22</option>
              <option value="R20">R20</option>
              <option value="R24">R24</option>
            </select>
          </div>
        </div>

        <div className="flex flex-wrap gap-2">
          <input
            type="text"
            value={topic}
            onChange={(e) => setTopic(e.target.value)}
            placeholder="Enter policy topic to compare..."
            className="flex-1 min-w-[240px] px-3.5 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-600/20 focus:border-teal-700"
          />
          <button
            type="submit"
            disabled={loading}
            className="px-4 py-2 rounded-lg bg-[#0B172A] hover:bg-slate-800 disabled:opacity-50 text-white text-sm font-medium"
          >
            {loading ? "Comparing..." : "Compare Evidence"}
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2 pt-1">
          <span className="text-[11px] text-slate-400">Presets:</span>
          {PRESET_TOPICS.map((pt) => (
            <button
              key={pt}
              type="button"
              onClick={() => runCompare(pt)}
              className="text-xs px-2.5 py-1 rounded-md border border-slate-200 bg-slate-50 hover:bg-teal-50 hover:border-teal-300 text-slate-700"
            >
              {pt}
            </button>
          ))}
        </div>
      </form>

      {error && (
        <div className="text-xs text-red-700 bg-red-50 border border-red-200 rounded-lg px-3 py-2">
          {error}
        </div>
      )}

      {comparison && (
        <div className="grid md:grid-cols-2 gap-5">
          {renderSide(comparison.left)}
          {renderSide(comparison.right)}
        </div>
      )}
    </div>
  );
}
