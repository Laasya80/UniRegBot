"use client";

import React, { useState } from "react";
import {
  BookOpen,
  Calculator,
  FileCheck2,
  GitCompare,
  LogOut,
  MessageSquareText,
  ShieldCheck,
} from "lucide-react";
import type { UserProfile } from "@/lib/types";
import { AskWorkspace } from "./AskWorkspace";
import { CalculatorsWorkspace } from "./CalculatorsWorkspace";
import { CompareRulesWorkspace } from "./CompareRulesWorkspace";
import { DocumentsAdminWorkspace } from "./DocumentsAdminWorkspace";
import { PdfInspectorDrawer } from "./PdfInspectorDrawer";

interface PortalShellProps {
  user: UserProfile;
  onLogout: () => Promise<void>;
}

type NavTab = "ask" | "calculators" | "compare" | "documents";

export function PortalShell({ user, onLogout }: PortalShellProps) {
  const [activeTab, setActiveTab] = useState<NavTab>("ask");
  const [inspector, setInspector] = useState<{
    documentId: string | null;
    page: number;
    quote?: string;
  }>({ documentId: null, page: 1 });
  const [notesRefresh, setNotesRefresh] = useState(0);

  const navItems: Array<{
    id: NavTab;
    label: string;
    icon: React.ReactNode;
    visible: boolean;
  }> = [
    {
      id: "ask",
      label: "Ask & Cite",
      icon: <MessageSquareText className="w-4 h-4" />,
      visible: true,
    },
    {
      id: "calculators",
      label: "Academic Tools",
      icon: <Calculator className="w-4 h-4" />,
      visible: true,
    },
    {
      id: "compare",
      label: "Compare Rules",
      icon: <GitCompare className="w-4 h-4" />,
      visible: user.role === "faculty" || user.role === "admin",
    },
    {
      id: "documents",
      label: user.role === "admin" ? "Admin & Governance" : "Approved PDFs",
      icon:
        user.role === "admin" ? (
          <FileCheck2 className="w-4 h-4" />
        ) : (
          <BookOpen className="w-4 h-4" />
        ),
      visible: true,
    },
  ];

  const openInspector = (documentId: string, page = 1, quote?: string) => {
    setInspector({ documentId, page, quote });
  };

  return (
    <div className="min-h-screen bg-[#F8FAFC] flex flex-col">
      {/* Top Navigation Shell */}
      <header className="sticky top-0 z-30 bg-white/95 backdrop-blur-sm border-b border-slate-200">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-14 flex items-center justify-between gap-4">
          <div className="flex items-center gap-6 min-w-0">
            <div className="flex items-center gap-2.5 shrink-0">
              <div className="w-7 h-7 rounded-md bg-[#0B172A] text-white flex items-center justify-center text-xs font-semibold">
                UR
              </div>
              <span className="font-semibold text-[15px] tracking-tight text-[#0B172A]">
                UniRegBot
              </span>
            </div>

            <nav className="hidden md:flex items-center gap-1">
              {navItems
                .filter((i) => i.visible)
                .map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setActiveTab(item.id)}
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition-colors ${
                      activeTab === item.id
                        ? "bg-[#0B172A] text-white"
                        : "text-slate-600 hover:text-[#0B172A] hover:bg-slate-100"
                    }`}
                  >
                    {item.icon}
                    {item.label}
                  </button>
                ))}
            </nav>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <div className="hidden sm:flex items-center gap-2 text-right">
              <div>
                <div className="text-xs font-medium text-[#0B172A]">{user.full_name}</div>
                <div className="text-[11px] text-slate-500">
                  {user.institution_code} ·{" "}
                  <span className="capitalize font-medium text-teal-800">{user.role}</span>
                </div>
              </div>
            </div>
            <span className="inline-flex items-center gap-1 text-[11px] font-medium px-2 py-0.5 rounded-full bg-teal-50 text-teal-800 border border-teal-200 sm:hidden">
              <ShieldCheck className="w-3 h-3" />
              {user.role}
            </span>
            <button
              type="button"
              onClick={onLogout}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 hover:text-[#0B172A] border border-slate-200 px-2.5 py-1.5 rounded-lg bg-white"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Sign out</span>
            </button>
          </div>
        </div>

        {/* Mobile Nav */}
        <div className="md:hidden border-t border-slate-100 px-4 py-2 flex items-center gap-1 overflow-x-auto">
          {navItems
            .filter((i) => i.visible)
            .map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap ${
                  activeTab === item.id
                    ? "bg-[#0B172A] text-white"
                    : "text-slate-600 hover:bg-slate-100"
                }`}
              >
                {item.icon}
                {item.label}
              </button>
            ))}
        </div>
      </header>

      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 py-6">
        {activeTab === "ask" && (
          <AskWorkspace
            user={user}
            onInspectCitation={openInspector}
            refreshSignal={notesRefresh}
          />
        )}
        {activeTab === "calculators" && (
          <CalculatorsWorkspace user={user} onInspectCitation={openInspector} />
        )}
        {activeTab === "compare" && (
          <CompareRulesWorkspace onInspectCitation={openInspector} />
        )}
        {activeTab === "documents" && (
          <DocumentsAdminWorkspace user={user} onInspectDocument={openInspector} />
        )}
      </main>

      <PdfInspectorDrawer
        key={`${inspector.documentId || "none"}-${inspector.page}`}
        documentId={inspector.documentId}
        initialPage={inspector.page}
        highlightQuote={inspector.quote}
        onClose={() => setInspector({ documentId: null, page: 1 })}
        onNoteSaved={() => setNotesRefresh((n) => n + 1)}
      />
    </div>
  );
}
