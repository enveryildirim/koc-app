"use client";
import { useState } from "react";
import Link from "next/link";
import { send } from "@/shared/ui/request";
import { CONDUCT, CONDUCT_KEYS } from "../../term-report";

type Row = { id: string; name: string; studentNo: string; attendance: number | null; oral: number | null; written: number | null; memorization: string; debts: number; conduct: string; comment: string };
type State = "saving" | "saved" | "error";

const fmt = (n: number | null) => (n === null ? "—" : n.toLocaleString("tr-TR", { maximumFractionDigits: 1 }));

/**
 * Devre karnesinin özet tablosu ve elle yazılan kısmı: adab seçildiğinde, görüş alanından çıkınca kaydedilir.
 * Diğer sütunlar kayıtlardan hesaplanır.
 */
/** `previewBase`: tek öğrencinin karnesinin adresi; sonuna öğrenci kimliği eklenir. */
export default function TermNoteEditor({ termId, rows: initial, previewBase }: { termId: string; rows: Row[]; previewBase: string }) {
  const [rows, setRows] = useState(initial);
  const [state, setState] = useState<Record<string, State>>({});
  const [error, setError] = useState("");

  async function save(id: string, patch: Partial<Pick<Row, "conduct" | "comment">>) {
    const row = rows.find((r) => r.id === id);
    if (!row) return;
    const next = { ...row, ...patch };
    setRows((list) => list.map((r) => (r.id === id ? next : r)));
    setState((s) => ({ ...s, [id]: "saving" }));
    const r = await send("/api/org/term-reports", "PUT", { termId, studentId: id, conduct: next.conduct, comment: next.comment });
    setState((s) => ({ ...s, [id]: r.ok ? "saved" : "error" }));
    setError(r.ok ? "" : r.error);
  }

  return (
    <div className="card overflow-x-auto">
      {error && <p role="alert" className="border-b border-rule px-3 py-2 text-sm text-red-700">{error}</p>}
      <table className="w-full text-sm">
        <thead>
          <tr className="border-b border-rule text-left text-xs text-lead">
            <th className="px-3 py-2 font-medium">Öğrenci</th>
            <th className="px-2 py-2 text-right font-medium">Devam</th>
            <th className="px-2 py-2 text-right font-medium">Şifâhî</th>
            <th className="px-2 py-2 text-right font-medium">Tahriri</th>
            <th className="px-2 py-2 text-right font-medium">Ezber</th>
            <th className="px-2 py-2 font-medium">Adab</th>
            <th className="px-2 py-2 font-medium">Hoca görüşü</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-rule/70">
          {rows.map((r) => (
            <tr key={r.id} className="align-top">
              <td className="px-3 py-2">
                <Link href={`${previewBase}${r.id}`} className="hover:text-brand-600">{r.name}</Link>
                <span className="block text-xs text-lead">
                  {r.studentNo}
                  {state[r.id] === "saving" && " · kaydediliyor…"}
                  {state[r.id] === "saved" && " · kaydedildi ✓"}
                  {state[r.id] === "error" && <span className="text-red-700"> · kaydedilemedi</span>}
                </span>
              </td>
              <td className="px-2 py-2 text-right tabular-nums">{r.attendance === null ? "—" : `%${r.attendance}`}</td>
              <td className="px-2 py-2 text-right tabular-nums">{fmt(r.oral)}</td>
              <td className="px-2 py-2 text-right tabular-nums">{fmt(r.written)}</td>
              <td className="px-2 py-2 text-right tabular-nums">
                {r.memorization}
                {r.debts > 0 && <span className="block text-xs text-red-700">{r.debts} gecikmiş</span>}
              </td>
              <td className="px-2 py-2">
                <select
                  aria-label={`${r.name} adab notu`}
                  className="input py-1 text-sm"
                  value={r.conduct}
                  onChange={(e) => save(r.id, { conduct: e.target.value })}
                >
                  <option value="">—</option>
                  {CONDUCT_KEYS.map((k) => <option key={k} value={k}>{CONDUCT[k]}</option>)}
                </select>
              </td>
              <td className="min-w-64 px-2 py-2">
                <textarea
                  aria-label={`${r.name} hoca görüşü`}
                  className="input min-h-10 py-1 text-sm"
                  rows={2}
                  maxLength={1000}
                  defaultValue={r.comment}
                  onBlur={(e) => { if (e.target.value !== r.comment) void save(r.id, { comment: e.target.value }); }}
                />
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
