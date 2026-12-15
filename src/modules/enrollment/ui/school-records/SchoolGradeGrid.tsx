"use client";
import { useState } from "react";
import { send } from "@/shared/ui/request";
import { GRADE_FIELDS, GRADE_LABELS, GRADE_SHORT, SCHOOL_PASS_SCORE, formatSchoolScore, parseSchoolScore, termScore, type GradeField, type Grades } from "../../school-records";

type Row = { id: string; name: string; studentNo: string; grades: Grades };
type State = "saving" | "saved" | "error";

/**
 * Bir okul dersinin dönemlik not çizelgesi: öğrenci × 1. ve 2. yazılı, 1. ve 2. performans. Hücreden çıkınca kaydedilir;
 * boşaltılan hücre notu siler. Dönem puanı girilen notların ortalamasıdır.
 */
export default function SchoolGradeGrid({ termId, subjectId, subjectName, rows: initial }: {
  termId: string; subjectId: string; subjectName: string; rows: Row[];
}) {
  const [rows, setRows] = useState(initial);
  const [draft, setDraft] = useState<Record<string, string>>({});
  const [state, setState] = useState<Record<string, State>>({});
  const [error, setError] = useState("");
  const cellKey = (id: string, f: GradeField) => `${id}:${f}`;

  async function commit(row: Row, f: GradeField) {
    const k = cellKey(row.id, f);
    const text = draft[k];
    if (text === undefined) return;
    const parsed = parseSchoolScore(text);
    if (Number.isNaN(parsed)) {
      setState((s) => ({ ...s, [row.id]: "error" }));
      setError(`${row.name}: ${GRADE_LABELS[f]} 0–100 arasında olmalı.`);
      return;
    }
    const value = parsed ?? null;
    setDraft((d) => Object.fromEntries(Object.entries(d).filter(([key]) => key !== k)));
    if ((row.grades[f] ?? null) === value) return;
    setRows((list) => list.map((r) => (r.id === row.id ? { ...r, grades: { ...r.grades, [f]: value } } : r)));
    setState((s) => ({ ...s, [row.id]: "saving" }));
    const r = await send("/api/org/school-grades", "PUT", { termId, studentId: row.id, subjectId, field: f, value });
    setState((s) => ({ ...s, [row.id]: r.ok ? "saved" : "error" }));
    setError(r.ok ? "" : r.error);
  }

  return (
    <div className="card overflow-x-auto">
      {error && <p role="alert" className="border-b border-rule px-3 py-2 text-sm text-red-700">{error}</p>}
      <table className="w-full text-sm">
        <thead>
          <tr className="border-b border-rule text-left text-xs text-lead">
            <th className="px-3 py-2 font-medium">Öğrenci</th>
            {GRADE_FIELDS.map((f) => <th key={f} className="px-2 py-2 text-right font-medium" title={GRADE_LABELS[f]}>{GRADE_SHORT[f]}</th>)}
            <th className="px-3 py-2 text-right font-medium">Dönem puanı</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-rule/70">
          {rows.map((r) => {
            const score = termScore(r.grades);
            return (
              <tr key={r.id}>
                <td className="px-3 py-1.5">
                  {r.name}
                  <span className="block text-xs text-lead">
                    {r.studentNo}
                    {state[r.id] === "saving" && " · kaydediliyor…"}
                    {state[r.id] === "saved" && " · kaydedildi ✓"}
                    {state[r.id] === "error" && <span className="text-red-700"> · kaydedilemedi</span>}
                  </span>
                </td>
                {GRADE_FIELDS.map((f) => {
                  const k = cellKey(r.id, f);
                  const saved = r.grades[f];
                  return (
                    <td key={f} className="px-2 py-1.5 text-right">
                      <input
                        aria-label={`${r.name} ${subjectName} ${GRADE_LABELS[f]}`}
                        inputMode="decimal"
                        className="input w-16 py-1 text-right tabular-nums"
                        value={draft[k] ?? (typeof saved === "number" ? String(saved).replace(".", ",") : "")}
                        onChange={(e) => setDraft((d) => ({ ...d, [k]: e.target.value }))}
                        onBlur={() => void commit(r, f)}
                        onKeyDown={(e) => { if (e.key === "Enter") e.currentTarget.blur(); }}
                      />
                    </td>
                  );
                })}
                <td className={`px-3 py-1.5 text-right font-semibold tabular-nums ${score !== null && score < SCHOOL_PASS_SCORE ? "text-red-700" : ""}`}>
                  {formatSchoolScore(score)}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
