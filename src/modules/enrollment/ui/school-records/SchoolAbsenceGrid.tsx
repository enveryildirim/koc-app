"use client";
import { useState } from "react";
import { send } from "@/shared/ui/request";
import { ABSENCE_STATUS, absenceStatus, parseAbsenceDays, type AbsenceLimits } from "../../school-records";

type Days = { excused: number; unexcused: number };
type Row = { id: string; name: string; studentNo: string; term: Days; others: Days };
type State = "saving" | "saved" | "error";
type Kind = keyof Days;

const fmt = (n: number) => n.toLocaleString("tr-TR", { maximumFractionDigits: 1 });
const LABELS: Record<Kind, string> = { excused: "özürlü", unexcused: "özürsüz" };

/**
 * Okul devamsızlığı: seçili dönemin özürlü ve özürsüz gün sayısı elle girilir (hücreden çıkınca kaydedilir). Yıllık
 * toplam diğer dönemlerle birlikte hesaplanır ve birimin sınırına göre uyarı verilir.
 */
export default function SchoolAbsenceGrid({ termId, termName, limits, rows: initial }: {
  termId: string; termName: string; limits: AbsenceLimits; rows: Row[];
}) {
  const [rows, setRows] = useState(initial);
  const [draft, setDraft] = useState<Record<string, string>>({});
  const [state, setState] = useState<Record<string, State>>({});
  const [error, setError] = useState("");

  async function commit(row: Row, kind: Kind) {
    const k = `${row.id}:${kind}`;
    const text = draft[k];
    if (text === undefined) return;
    const parsed = parseAbsenceDays(text);
    if (Number.isNaN(parsed)) {
      setState((s) => ({ ...s, [row.id]: "error" }));
      setError(`${row.name}: gün sayısı 0–365 arasında, tam ya da yarım olmalı.`);
      return;
    }
    setDraft((d) => Object.fromEntries(Object.entries(d).filter(([key]) => key !== k)));
    const next = { ...row.term, [kind]: parsed ?? 0 };
    if (next.excused === row.term.excused && next.unexcused === row.term.unexcused) return;
    setRows((list) => list.map((r) => (r.id === row.id ? { ...r, term: next } : r)));
    setState((s) => ({ ...s, [row.id]: "saving" }));
    const r = await send("/api/org/school-absences", "PUT", { termId, studentId: row.id, ...next });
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
            <th className="px-2 py-2 text-right font-medium">{termName} özürlü</th>
            <th className="px-2 py-2 text-right font-medium">{termName} özürsüz</th>
            <th className="px-2 py-2 text-right font-medium">Yıl özürsüz</th>
            <th className="px-2 py-2 text-right font-medium">Yıl toplam</th>
            <th className="px-3 py-2 font-medium">Durum</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-rule/70">
          {rows.map((r) => {
            const year = { excused: r.term.excused + r.others.excused, unexcused: r.term.unexcused + r.others.unexcused };
            const status = absenceStatus(year, limits);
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
                {(["excused", "unexcused"] as const).map((kind) => {
                  const k = `${r.id}:${kind}`;
                  return (
                    <td key={kind} className="px-2 py-1.5 text-right">
                      <input
                        aria-label={`${r.name} ${termName} ${LABELS[kind]} gün`}
                        inputMode="decimal"
                        className="input w-16 py-1 text-right tabular-nums"
                        value={draft[k] ?? (r.term[kind] ? fmt(r.term[kind]) : "")}
                        onChange={(e) => setDraft((d) => ({ ...d, [k]: e.target.value }))}
                        onBlur={() => void commit(r, kind)}
                        onKeyDown={(e) => { if (e.key === "Enter") e.currentTarget.blur(); }}
                      />
                    </td>
                  );
                })}
                <td className="px-2 py-1.5 text-right tabular-nums">{fmt(year.unexcused)} / {limits.unexcused}</td>
                <td className="px-2 py-1.5 text-right tabular-nums">{fmt(year.excused + year.unexcused)} / {limits.total}</td>
                <td className={`px-3 py-1.5 text-sm font-medium ${status === "over" ? "text-red-700" : status === "near" ? "text-amber-800" : "text-lead"}`}>
                  {ABSENCE_STATUS[status] || "—"}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
