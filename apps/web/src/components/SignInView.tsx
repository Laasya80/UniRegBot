"use client";

import React, { useState } from "react";
import { ArrowRight, BookOpenCheck, Calculator, FileCheck2, Lock, ShieldCheck } from "lucide-react";
import type { DemoAccount } from "@/lib/types";

interface SignInViewProps {
  demoAccounts: DemoAccount[];
  onLogin: (email: string, password: string) => Promise<void>;
}

const ROLE_LABELS: Record<string, { label: string; tone: string }> = {
  student: { label: "Student", tone: "bg-teal-50 text-teal-800 border-teal-200" },
  faculty: { label: "Faculty", tone: "bg-indigo-50 text-indigo-800 border-indigo-200" },
  admin: { label: "Admin", tone: "bg-amber-50 text-amber-800 border-amber-200" },
};

export function SignInView({ demoAccounts, onLogin }: SignInViewProps) {
  const [email, setEmail] = useState("student@mrecw.demo");
  const [password, setPassword] = useState("unireg-demo-2026");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      await onLogin(email, password);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to sign in");
    } finally {
      setLoading(false);
    }
  };

  const handleDemoClick = async (acc: DemoAccount) => {
    setEmail(acc.email);
    setPassword("unireg-demo-2026");
    setError(null);
    setLoading(true);
    try {
      await onLogin(acc.email, "unireg-demo-2026");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to sign in");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F8FAFC] flex flex-col justify-between">
      <header className="border-b border-slate-200/80 bg-white/80 backdrop-blur-sm">
        <div className="max-w-6xl mx-auto px-6 h-14 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-7 h-7 rounded-md bg-[#0B172A] text-white flex items-center justify-center text-xs font-semibold tracking-tight">
              UR
            </div>
            <span className="font-semibold text-[15px] tracking-tight text-[#0B172A]">
              UniRegBot
            </span>
            <span className="hidden sm:inline-block text-xs text-slate-400 pl-2 border-l border-slate-200">
              Academic Regulations & Policy Assistant
            </span>
          </div>
          <span className="inline-flex items-center gap-1.5 text-xs font-medium text-teal-800 bg-teal-50 border border-teal-200/80 px-2.5 py-1 rounded-full">
            <ShieldCheck className="w-3.5 h-3.5" />
            Local Traceable Mode
          </span>
        </div>
      </header>

      <main className="max-w-6xl w-full mx-auto px-6 py-12 grid lg:grid-cols-12 gap-10 items-start">
        <section className="lg:col-span-7 space-y-8 pt-2">
          <div className="space-y-3">
            <p className="text-xs font-semibold uppercase tracking-widest text-teal-700">
              Institution-Scoped Academic Guidance
            </p>
            <h1 className="text-3xl sm:text-4xl font-semibold tracking-tight text-[#0B172A] leading-tight">
              Every academic answer backed by an exact regulation page.
            </h1>
            <p className="text-[15px] text-slate-600 leading-relaxed max-w-xl">
              UniRegBot filters official PDFs by institution, programme, regulation code, and
              admission batch before answering—and abstains cleanly whenever approved evidence is
              missing.
            </p>
          </div>

          <div className="grid sm:grid-cols-3 gap-4">
            <div className="bg-white border border-slate-200/90 rounded-xl p-4 space-y-2">
              <BookOpenCheck className="w-4 h-4 text-teal-700" />
              <h2 className="text-sm font-semibold text-[#0B172A]">Validated Citations</h2>
              <p className="text-xs text-slate-500 leading-relaxed">
                Every claim is checked against verbatim extracted text and linked to its PDF page.
              </p>
            </div>
            <div className="bg-white border border-slate-200/90 rounded-xl p-4 space-y-2">
              <Calculator className="w-4 h-4 text-teal-700" />
              <h2 className="text-sm font-semibold text-[#0B172A]">Decimal Calculators</h2>
              <p className="text-xs text-slate-500 leading-relaxed">
                Attendance, promotion, SGPA/CGPA, and graduation checks read verified policy rules.
              </p>
            </div>
            <div className="bg-white border border-slate-200/90 rounded-xl p-4 space-y-2">
              <FileCheck2 className="w-4 h-4 text-teal-700" />
              <h2 className="text-sm font-semibold text-[#0B172A]">Governed Lifecycle</h2>
              <p className="text-xs text-slate-500 leading-relaxed">
                Draft circulars in review never answer queries until approved and published.
              </p>
            </div>
          </div>

          <div className="bg-white border border-slate-200/90 rounded-xl p-5 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                One-Click Demo Workspaces
              </h3>
              <span className="text-[11px] text-slate-400">
                Membership is server-checked per institution
              </span>
            </div>
            <div className="grid sm:grid-cols-2 gap-2.5">
              {demoAccounts.map((acc) => {
                const badge = ROLE_LABELS[acc.role] || ROLE_LABELS.student;
                return (
                  <button
                    key={acc.email}
                    type="button"
                    disabled={loading}
                    onClick={() => handleDemoClick(acc)}
                    className="group text-left border border-slate-200 hover:border-teal-600/50 hover:bg-teal-50/30 rounded-lg p-3 transition-colors"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-sm font-medium text-[#0B172A] truncate">
                        {acc.full_name}
                      </span>
                      <span
                        className={`text-[11px] font-medium px-2 py-0.5 rounded-full border ${badge.tone}`}
                      >
                        {badge.label}
                      </span>
                    </div>
                    <p className="text-xs text-slate-500 mt-1 truncate">
                      {acc.institution_short_name} · {acc.programme || "All"} {acc.regulation_code || ""}
                    </p>
                    <p className="text-[11px] font-mono text-slate-400 mt-0.5 truncate">
                      {acc.email}
                    </p>
                  </button>
                );
              })}
            </div>
          </div>
        </section>

        <section className="lg:col-span-5">
          <div className="bg-white border border-slate-200 rounded-xl p-6 sm:p-7 shadow-[0_1px_3px_rgba(15,23,42,0.04)]">
            <div className="space-y-1.5 mb-6">
              <div className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-500">
                <Lock className="w-3.5 h-3.5" />
                Portal Sign In
              </div>
              <h2 className="text-xl font-semibold text-[#0B172A]">
                Access your institution workspace
              </h2>
              <p className="text-xs text-slate-500">
                Public registration cannot self-assign roles or institutions; accounts are
                provisioned by institution administrators.
              </p>
            </div>

            <form onSubmit={handleSubmit} className="space-y-4">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1.5">
                  Institutional Email
                </label>
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-600/20 focus:border-teal-700"
                  placeholder="student@mrecw.demo"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1.5">
                  Password
                </label>
                <input
                  type="password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-600/20 focus:border-teal-700"
                />
                <p className="text-[11px] text-slate-400 mt-1">
                  Local demo password: <code className="font-mono text-slate-600">unireg-demo-2026</code>
                </p>
              </div>

              {error && (
                <div className="text-xs text-red-700 bg-red-50 border border-red-200 rounded-lg px-3 py-2">
                  {error}
                </div>
              )}

              <button
                type="submit"
                disabled={loading}
                className="w-full inline-flex items-center justify-center gap-2 bg-[#0B172A] hover:bg-slate-800 disabled:opacity-60 text-white text-sm font-medium py-2.5 px-4 rounded-lg transition-colors"
              >
                {loading ? "Signing in..." : "Sign in to portal"}
                <ArrowRight className="w-4 h-4" />
              </button>
            </form>
          </div>
        </section>
      </main>

      <footer className="border-t border-slate-200/70 py-4 px-6 text-center text-xs text-slate-400">
        UniRegBot · Built for inspectable academic policy decisions · Sample demo PDFs are for local verification
      </footer>
    </div>
  );
}
