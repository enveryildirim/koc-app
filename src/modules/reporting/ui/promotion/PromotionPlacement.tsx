"use client";
import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { send } from "@/shared/ui/request";
import { LEVEL_DECISIONS, type LevelDecisionKind } from "@/modules/enrollment/academicYear";

type Row = { id: string; name: string; decision: LevelDecisionKind; classroomId: string | null };

/**
 * Kararı verilmiş öğrencileri yeni yılın gruplarına yerleştirir (kurum yöneticisi). Önerilen grup: kalan için aynı
 * adlı grup, geçen için bir üst seviye. Kayıt, Eğitim yılları'ndaki aktarım önizlemesine yazılır.
 */
export default function PromotionPlacement({ targetId, targetLabel, classrooms, rows }: {
  targetId: string; targetLabel: string; classrooms: { id: string; name: string }[]; rows: Row[];
}) {
  const router = useRouter();
  const [choice, setChoice] = useState<Record<string, string>>(Object.fromEntries(rows.map((r) => [r.id, r.classroomId ?? ""])));
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ text: string; error?: boolean }>();
  const missing = rows.filter((r) => !choice[r.id]).length;

  async function save() {
    setBusy(true);
    setMsg(undefined);
    const r = await send<{ placed: number }>("/api/org/level-decisions/placement", "POST", {
      targetId,
      students: rows.map((row) => ({ id: row.id, classroomId: choice[row.id] })),
    });
    setBusy(false);
    if (!r.ok) return setMsg({ text: r.error, error: true });
    setMsg({ text: `${r.data.placed} öğrenci ${targetLabel} yılının gruplarına yerleştirildi.` });
    router.refresh();
  }

  return (
    <div className="space-y-3">
      <div className="card overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-rule text-left text-xs text-lead">
              <th className="px-3 py-2 font-medium">Öğrenci</th>
              <th className="px-2 py-2 font-medium">Karar</th>
              <th className="px-2 py-2 font-medium">{targetLabel} grubu</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-rule/70">
            {rows.map((r) => (
              <tr key={r.id}>
                <td className="px-3 py-1.5">{r.name}</td>
                <td className="px-2 py-1.5">{LEVEL_DECISIONS[r.decision]}</td>
                <td className="px-2 py-1.5">
                  <select aria-label={`${r.name} yeni grubu`} className="input py-1 text-sm" value={choice[r.id]} onChange={(e) => setChoice({ ...choice, [r.id]: e.target.value })}>
                    <option value="">Grup seçin…</option>
                    {classrooms.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                  </select>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="flex flex-wrap items-center gap-3">
        <button type="button" className="btn-primary" disabled={busy || missing > 0} onClick={() => void save()}>Yeni yıla yerleştir</button>
        {missing > 0 && <span className="text-sm text-amber-800">{missing} öğrencinin grubu seçilmedi.</span>}
        <Link href="/kurum/egitim-yillari" className="text-sm text-lead underline">Aktarımın tamamı: Eğitim yılları</Link>
      </div>
      {msg && <p role={msg.error ? "alert" : "status"} className={`text-sm ${msg.error ? "text-red-700" : "text-emerald-700"}`}>{msg.text}</p>}
    </div>
  );
}
