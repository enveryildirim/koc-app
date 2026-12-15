"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { send } from "@/shared/ui/request";
import { LEVEL_DECISIONS } from "@/modules/enrollment/academicYear";

type Row = {
  id: string; name: string; studentNo: string; guest: boolean;
  metrics: { attendance: number | null; oral: number | null; memorization: number | null };
  suggestion: "" | "PASS" | "REPEAT"; reasons: string[]; decision: string | null;
};

const TONE: Record<string, string> = { PASS: "bg-emerald-50 text-emerald-700", REPEAT: "bg-red-50 text-red-700" };
const fmt = (n: number | null, pct = false) => (n === null ? "—" : `${pct ? "%" : ""}${n.toLocaleString("tr-TR", { maximumFractionDigits: 1 })}`);

/**
 * Seviye geçiş listesi: ölçütler, sistemin önerisi ve etüt mesulünün kararı. Karar seçilince kaydedilir; "Önerileri
 * onayla" kararı olmayan ve önerisi olan öğrencilerin kararını öneriyle doldurur.
 */
export default function PromotionList({ rows: initial }: { rows: Row[] }) {
  const router = useRouter();
  const [rows, setRows] = useState(initial);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const pending = rows.filter((r) => !r.guest && !r.decision && r.suggestion);

  async function save(list: { id: string; decision: string | null }[]) {
    setBusy(true);
    setError("");
    const byId = new Map(rows.map((r) => [r.id, r]));
    const r = await send("/api/org/level-decisions", "PUT", {
      decisions: list.map((d) => ({ studentId: d.id, decision: d.decision, suggested: byId.get(d.id)?.suggestion ?? "" })),
    });
    setBusy(false);
    if (!r.ok) return setError(r.error);
    const next = new Map(list.map((d) => [d.id, d.decision]));
    setRows((all) => all.map((row) => (next.has(row.id) ? { ...row, decision: next.get(row.id) ?? null } : row)));
    router.refresh();
  }

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-3">
        <button type="button" className="btn-secondary" disabled={busy || !pending.length} onClick={() => void save(pending.map((r) => ({ id: r.id, decision: r.suggestion })))}>
          Önerileri onayla ({pending.length})
        </button>
        <span className="text-sm text-lead">Kararı olmayan öğrencilere sistemin önerisi karar olarak yazılır; sonra tek tek değiştirebilirsiniz.</span>
      </div>
      {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
      <div className="card overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-rule text-left text-xs text-lead">
              <th className="px-3 py-2 font-medium">Öğrenci</th>
              <th className="px-2 py-2 text-right font-medium">Devam</th>
              <th className="px-2 py-2 text-right font-medium">Şifâhî</th>
              <th className="px-2 py-2 text-right font-medium">Ezber</th>
              <th className="px-2 py-2 font-medium">Öneri</th>
              <th className="px-2 py-2 font-medium">Karar</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-rule/70">
            {rows.map((r) => (
              <tr key={r.id} className="align-top">
                <td className="px-3 py-2">
                  {r.name}
                  <span className="block text-xs text-lead">{r.studentNo}{r.guest && " · ek üye (karar ana grubunda)"}</span>
                </td>
                <td className="px-2 py-2 text-right tabular-nums">{fmt(r.metrics.attendance, true)}</td>
                <td className="px-2 py-2 text-right tabular-nums">{fmt(r.metrics.oral)}</td>
                <td className="px-2 py-2 text-right tabular-nums">{fmt(r.metrics.memorization, true)}</td>
                <td className="px-2 py-2">
                  {r.suggestion ? (
                    <span className={`badge ${TONE[r.suggestion]}`}>{LEVEL_DECISIONS[r.suggestion]}</span>
                  ) : (
                    <span className="text-xs text-lead">Veri yok</span>
                  )}
                  {r.reasons.length > 0 && <span className="mt-0.5 block text-xs text-lead">{r.reasons.join(" · ")}</span>}
                </td>
                <td className="px-2 py-2">
                  {r.guest ? <span className="text-xs text-lead">—</span> : (
                    <select
                      aria-label={`${r.name} kararı`}
                      className={`input py-1 text-sm ${r.decision && r.suggestion && r.decision !== r.suggestion ? "ring-2 ring-amber-400" : ""}`}
                      value={r.decision ?? ""}
                      disabled={busy}
                      onChange={(e) => void save([{ id: r.id, decision: e.target.value || null }])}
                    >
                      <option value="">Karar yok</option>
                      <option value="PASS">{LEVEL_DECISIONS.PASS}</option>
                      <option value="REPEAT">{LEVEL_DECISIONS.REPEAT}</option>
                    </select>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        <p className="border-t border-rule px-3 py-2 text-xs text-lead">Sarı çerçeve: karar sistemin önerisinden farklı.</p>
      </div>
    </div>
  );
}
