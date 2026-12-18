"use client";

import React, { useEffect, useMemo, useState } from "react";
import { Calculator, CheckCircle2, FileText, Plus, Trash2, XCircle } from "lucide-react";
import { api } from "@/lib/api";
import type { CalculatorResult, PolicyRuleVersion, UserProfile } from "@/lib/types";

interface CalculatorsWorkspaceProps {
  user: UserProfile;
  onInspectCitation: (docId: string, page: number) => void;
}

type CalcTab = "attendance" | "credits" | "promotion" | "sgpa" | "graduation";

export function CalculatorsWorkspace({ user, onInspectCitation }: CalculatorsWorkspaceProps) {
  const [tab, setTab] = useState<CalcTab>("attendance");
  const [ruleVersions, setRuleVersions] = useState<PolicyRuleVersion[]>([]);
  const [programme, setProgramme] = useState(user.programme || "B.Tech");
  const [regulation, setRegulation] = useState(user.regulation_code || "R22");
  const [batch, setBatch] = useState(
    user.admission_batch && user.admission_batch !== "ALL" ? user.admission_batch : "2023-2027"
  );

  // Attendance state
  const [classesHeld, setClassesHeld] = useState("100");
  const [classesAttended, setClassesAttended] = useState("70");
  const [medicalCert, setMedicalCert] = useState(true);
  const [upcomingClasses, setUpcomingClasses] = useState("20");

  // Credits & backlogs state
  const [regCredits, setRegCredits] = useState("80");
  const [earnedCredits, setEarnedCredits] = useState("72");
  const [activeBacklogs, setActiveBacklogs] = useState("2");

  // Promotion state
  const [currentYear, setCurrentYear] = useState("2");
  const [promoEarnedCredits, setPromoEarnedCredits] = useState("44");
  const [promoBacklogs, setPromoBacklogs] = useState("2");

  // SGPA / CGPA state
  const [courses, setCourses] = useState([
    { course_code: "CS501", credits: "4", grade_point: "9" },
    { course_code: "CS502", credits: "3", grade_point: "8" },
    { course_code: "CS503", credits: "3", grade_point: "10" },
  ]);
  const [priorCgpa, setPriorCgpa] = useState("8.00");
  const [priorCredits, setPriorCredits] = useState("80");

  // Graduation state
  const [totalEarned, setTotalEarned] = useState("160");
  const [gradCgpa, setGradCgpa] = useState("7.80");
  const [gradBacklogs, setGradBacklogs] = useState("0");
  const [nonCreditDone, setNonCreditDone] = useState(true);

  const [result, setResult] = useState<CalculatorResult | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    api
      .listRuleVersions()
      .then((res) => setRuleVersions(res.rule_versions))
      .catch(() => {});
  }, []);

  const activeRulePreview = useMemo(() => {
    return (
      ruleVersions.find(
        (r) =>
          r.programme === programme &&
          r.regulation_code === regulation &&
          (r.admission_batch === batch || r.admission_batch === "ALL") &&
          r.is_active === 1
      ) || null
    );
  }, [ruleVersions, programme, regulation, batch]);

  const runCalc = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError(null);
    try {
      let res: CalculatorResult;
      if (tab === "attendance") {
        res = await api.runAttendanceCalc({
          programme,
          regulation_code: regulation,
          admission_batch: batch,
          classes_held: Number(classesHeld),
          classes_attended: Number(classesAttended),
          medical_certificate: medicalCert,
          upcoming_classes: Number(upcomingClasses || 0),
        });
      } else if (tab === "credits") {
        res = await api.runCreditsCalc({
          programme,
          regulation_code: regulation,
          admission_batch: batch,
          registered_credits: regCredits,
          earned_credits: earnedCredits,
          active_backlogs: Number(activeBacklogs),
        });
      } else if (tab === "promotion") {
        res = await api.runPromotionCalc({
          programme,
          regulation_code: regulation,
          admission_batch: batch,
          current_year: Number(currentYear),
          earned_credits: promoEarnedCredits,
          active_backlogs: Number(promoBacklogs),
        });
      } else if (tab === "sgpa") {
        res = await api.runSgpaCalc({
          programme,
          regulation_code: regulation,
          admission_batch: batch,
          courses,
          prior_cgpa: priorCgpa || null,
          prior_credits: priorCredits || null,
        });
      } else {
        res = await api.runGraduationCalc({
          programme,
          regulation_code: regulation,
          admission_batch: batch,
          total_earned_credits: totalEarned,
          cgpa: gradCgpa,
          active_backlogs: Number(gradBacklogs),
          mandatory_non_credit_completed: nonCreditDone,
        });
      }
      setResult(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Calculation failed");
      setResult(null);
    } finally {
      setLoading(false);
    }
  };

  const TABS: Array<{ id: CalcTab; label: string }> = [
    { id: "attendance", label: "Attendance & Condonation" },
    { id: "credits", label: "Credits & Backlogs" },
    { id: "promotion", label: "Promotion Stages" },
    { id: "sgpa", label: "SGPA / CGPA" },
    { id: "graduation", label: "Graduation Checks" },
  ];

  return (
    <div className="space-y-4">
      <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-sm font-semibold text-[#0B172A]">
            Deterministic Academic Calculators
          </h2>
          <p className="text-xs text-slate-500">
            All arithmetic uses server-side Decimal precision against audited policy rule versions—no
            thresholds are hardcoded in the UI.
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
            value={regulation}
            onChange={(e) => setRegulation(e.target.value)}
            className="text-xs bg-white border border-slate-300 rounded-lg px-2.5 py-1.5"
          >
            <option value="R22">R22</option>
            <option value="R20">R20</option>
            <option value="R24">R24</option>
          </select>
          <select
            value={batch}
            onChange={(e) => setBatch(e.target.value)}
            className="text-xs bg-white border border-slate-300 rounded-lg px-2.5 py-1.5"
          >
            <option value="2023-2027">2023-2027</option>
            <option value="2025-2027">2025-2027</option>
            <option value="ALL">ALL</option>
          </select>
        </div>
      </div>

      <div className="flex flex-wrap gap-1.5 bg-slate-100 p-1 rounded-xl border border-slate-200">
        {TABS.map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => {
              setTab(t.id);
              setResult(null);
              setError(null);
            }}
            className={`px-3.5 py-2 rounded-lg text-xs font-medium transition-colors ${
              tab === t.id
                ? "bg-white text-[#0B172A] shadow-xs border border-slate-200"
                : "text-slate-600 hover:text-[#0B172A]"
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      <div className="grid lg:grid-cols-12 gap-5 items-start">
        <form
          onSubmit={runCalc}
          className="lg:col-span-6 bg-white border border-slate-200 rounded-xl p-5 space-y-4"
        >
          <div className="flex items-center justify-between border-b border-slate-100 pb-3">
            <h3 className="text-sm font-semibold text-[#0B172A] flex items-center gap-2">
              <Calculator className="w-4 h-4 text-teal-700" />
              Structured Inputs
            </h3>
            {activeRulePreview ? (
              <span className="text-[11px] font-mono text-teal-800 bg-teal-50 border border-teal-200 px-2 py-0.5 rounded-full">
                Rule: {activeRulePreview.version_label}
              </span>
            ) : (
              <span className="text-[11px] text-amber-700 bg-amber-50 border border-amber-200 px-2 py-0.5 rounded-full">
                No active rule for scope
              </span>
            )}
          </div>

          {tab === "attendance" && (
            <div className="grid sm:grid-cols-2 gap-3.5">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Classes Held
                </label>
                <input
                  type="number"
                  min={1}
                  value={classesHeld}
                  onChange={(e) => setClassesHeld(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg tabular-nums"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Classes Attended
                </label>
                <input
                  type="number"
                  min={0}
                  value={classesAttended}
                  onChange={(e) => setClassesAttended(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg tabular-nums"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Upcoming Classes (Scenario)
                </label>
                <input
                  type="number"
                  min={0}
                  value={upcomingClasses}
                  onChange={(e) => setUpcomingClasses(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg tabular-nums"
                />
              </div>
              <div className="flex items-end pb-2">
                <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={medicalCert}
                    onChange={(e) => setMedicalCert(e.target.checked)}
                    className="rounded border-slate-300 text-teal-700"
                  />
                  Medical / Genuine Grounds Certificate
                </label>
              </div>
            </div>
          )}

          {tab === "credits" && (
            <div className="grid sm:grid-cols-3 gap-3.5">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Registered Credits
                </label>
                <input
                  type="number"
                  step="0.5"
                  value={regCredits}
                  onChange={(e) => setRegCredits(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg tabular-nums"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Earned Credits
                </label>
                <input
                  type="number"
                  step="0.5"
                  value={earnedCredits}
                  onChange={(e) => setEarnedCredits(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg tabular-nums"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Active Backlogs
                </label>
                <input
                  type="number"
                  min={0}
                  value={activeBacklogs}
                  onChange={(e) => setActiveBacklogs(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg tabular-nums"
                />
              </div>
            </div>
          )}

          {tab === "promotion" && (
            <div className="grid sm:grid-cols-3 gap-3.5">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Current Year
                </label>
                <select
                  value={currentYear}
                  onChange={(e) => setCurrentYear(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                >
                  <option value="1">Year I → Year II</option>
                  <option value="2">Year II → Year III</option>
                  <option value="3">Year III → Year IV</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Cumulative Earned Credits
                </label>
                <input
                  type="number"
                  step="0.5"
                  value={promoEarnedCredits}
                  onChange={(e) => setPromoEarnedCredits(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg tabular-nums"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Active Backlogs
                </label>
                <input
                  type="number"
                  min={0}
                  value={promoBacklogs}
                  onChange={(e) => setPromoBacklogs(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg tabular-nums"
                />
              </div>
            </div>
          )}

          {tab === "sgpa" && (
            <div className="space-y-3">
              <div className="space-y-2">
                {courses.map((c, idx) => (
                  <div key={idx} className="grid grid-cols-12 gap-2 items-center">
                    <input
                      type="text"
                      value={c.course_code}
                      onChange={(e) => {
                        const copy = [...courses];
                        copy[idx].course_code = e.target.value;
                        setCourses(copy);
                      }}
                      placeholder="Code"
                      className="col-span-5 px-2.5 py-1.5 text-xs border border-slate-300 rounded-lg"
                    />
                    <input
                      type="number"
                      step="0.5"
                      value={c.credits}
                      onChange={(e) => {
                        const copy = [...courses];
                        copy[idx].credits = e.target.value;
                        setCourses(copy);
                      }}
                      placeholder="Credits"
                      className="col-span-3 px-2.5 py-1.5 text-xs border border-slate-300 rounded-lg tabular-nums"
                    />
                    <input
                      type="number"
                      step="0.5"
                      value={c.grade_point}
                      onChange={(e) => {
                        const copy = [...courses];
                        copy[idx].grade_point = e.target.value;
                        setCourses(copy);
                      }}
                      placeholder="Grade Pt"
                      className="col-span-3 px-2.5 py-1.5 text-xs border border-slate-300 rounded-lg tabular-nums"
                    />
                    <button
                      type="button"
                      disabled={courses.length <= 1}
                      onClick={() => setCourses(courses.filter((_, i) => i !== idx))}
                      className="col-span-1 text-slate-400 hover:text-red-600 disabled:opacity-30 flex justify-center"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
                <button
                  type="button"
                  onClick={() =>
                    setCourses([
                      ...courses,
                      { course_code: `CS50${courses.length + 1}`, credits: "3", grade_point: "8" },
                    ])
                  }
                  className="inline-flex items-center gap-1 text-xs font-medium text-teal-800 hover:underline"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Add course
                </button>
              </div>
              <div className="grid grid-cols-2 gap-3 pt-2 border-t border-slate-100">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Prior CGPA (Optional)
                  </label>
                  <input
                    type="text"
                    value={priorCgpa}
                    onChange={(e) => setPriorCgpa(e.target.value)}
                    className="w-full px-3 py-1.5 text-sm border border-slate-300 rounded-lg tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Prior Credits (Optional)
                  </label>
                  <input
                    type="text"
                    value={priorCredits}
                    onChange={(e) => setPriorCredits(e.target.value)}
                    className="w-full px-3 py-1.5 text-sm border border-slate-300 rounded-lg tabular-nums"
                  />
                </div>
              </div>
            </div>
          )}

          {tab === "graduation" && (
            <div className="grid sm:grid-cols-2 gap-3.5">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Total Earned Credits
                </label>
                <input
                  type="number"
                  step="0.5"
                  value={totalEarned}
                  onChange={(e) => setTotalEarned(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg tabular-nums"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Final CGPA
                </label>
                <input
                  type="number"
                  step="0.01"
                  value={gradCgpa}
                  onChange={(e) => setGradCgpa(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg tabular-nums"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Active Backlogs
                </label>
                <input
                  type="number"
                  min={0}
                  value={gradBacklogs}
                  onChange={(e) => setGradBacklogs(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg tabular-nums"
                />
              </div>
              <div className="flex items-end pb-2">
                <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={nonCreditDone}
                    onChange={(e) => setNonCreditDone(e.target.checked)}
                    className="rounded border-slate-300 text-teal-700"
                  />
                  Mandatory Non-Credit Courses Completed
                </label>
              </div>
            </div>
          )}

          {error && (
            <div className="text-xs text-red-700 bg-red-50 border border-red-200 rounded-lg px-3 py-2">
              {error}
            </div>
          )}

          <button
            type="submit"
            disabled={loading}
            className="w-full py-2.5 px-4 rounded-lg bg-[#0B172A] hover:bg-slate-800 disabled:opacity-50 text-white text-sm font-medium transition-colors"
          >
            {loading ? "Computing..." : "Run Verified Calculation"}
          </button>
        </form>

        {/* Result & Provenance Card */}
        <div className="lg:col-span-6 bg-white border border-slate-200 rounded-xl p-5 space-y-4 min-h-[280px]">
          {!result ? (
            <div className="h-56 flex flex-col items-center justify-center text-center px-6 space-y-2">
              <Calculator className="w-6 h-6 text-slate-300" />
              <p className="text-sm font-medium text-slate-600">
                Run a scenario to inspect exact Decimal output
              </p>
              <p className="text-xs text-slate-400">
                Every output includes formula steps and a link to the verified policy document.
              </p>
            </div>
          ) : (
            <div className="space-y-4">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                  Calculation Result
                </span>
                {result.eligible !== undefined ? (
                  result.eligible ? (
                    <span className="inline-flex items-center gap-1 text-xs font-semibold text-teal-800 bg-teal-50 border border-teal-200 px-2.5 py-0.5 rounded-full">
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      Eligible
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1 text-xs font-semibold text-amber-800 bg-amber-50 border border-amber-200 px-2.5 py-0.5 rounded-full">
                      <XCircle className="w-3.5 h-3.5" />
                      Not Eligible
                    </span>
                  )
                ) : (
                  <span className="text-xs font-semibold text-teal-800 bg-teal-50 border border-teal-200 px-2.5 py-0.5 rounded-full">
                    {result.eligibility || result.standing || "Computed"}
                  </span>
                )}
              </div>

              <p className="text-sm text-[#0B172A] font-medium leading-relaxed">
                {result.summary}
              </p>

              <div className="grid grid-cols-2 gap-2.5">
                {Object.entries(result.metrics).map(([k, v]) => (
                  <div
                    key={k}
                    className="rounded-lg border border-slate-200/90 bg-slate-50/50 px-3 py-2"
                  >
                    <div className="text-[11px] text-slate-500 capitalize">
                      {k.replace(/_/g, " ")}
                    </div>
                    <div className="text-sm font-semibold text-[#0B172A] tabular-nums mt-0.5">
                      {Array.isArray(v) ? (v.length ? v.join(", ") : "None") : String(v)}
                    </div>
                  </div>
                ))}
              </div>

              <div className="rounded-lg bg-slate-50 border border-slate-200 p-3 space-y-1">
                <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                  Arithmetic Audit Trail
                </div>
                {result.steps.map((step, i) => (
                  <div key={i} className="text-xs font-mono text-slate-600">
                    {step}
                  </div>
                ))}
              </div>

              <div className="pt-2 border-t border-slate-200 flex flex-wrap items-center justify-between gap-2 text-xs">
                <span className="text-slate-500">
                  Policy version:{" "}
                  <span className="font-mono font-medium text-slate-700">
                    {result.provenance.version_label}
                  </span>
                </span>
                {result.provenance.source_document_id && result.provenance.source_page && (
                  <button
                    type="button"
                    onClick={() =>
                      onInspectCitation(
                        result.provenance.source_document_id!,
                        result.provenance.source_page!
                      )
                    }
                    className="inline-flex items-center gap-1 font-medium text-teal-800 hover:underline"
                  >
                    <FileText className="w-3.5 h-3.5" />
                    {result.provenance.source_document_title} · p.{result.provenance.source_page}
                  </button>
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
