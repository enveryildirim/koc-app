"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { send } from "@/shared/ui/request";
import { fmtDay } from "@/shared/date";

const fmt = (d: string) => fmtDay(d, { day: "numeric", month: "long" });

type Undo = { kind: "marked"; ids: string[] } | { kind: "shifted"; from: string; to: string };

/**
 * Hiç işaretlenmemiş ama haftası geçmiş konusu olan plan (yıl ortasında kurulan plan) için tek uyarı ve iki çıkış:
 * geçmiş konuları toplu "işlendi" saymak ya da planı bu haftadan başlatmak. İkisi de hemen geri alınabilir.
 * Sayfa yenilense de geri alma satırı kalsın diye bileşen her zaman çizilir; `show` uyarıyı açar.
 */
export default function PlanCatchUp({ planId, show, startDate, due, thisWeek }: { planId: string; show: boolean; startDate: string; due: number; thisWeek: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [undo, setUndo] = useState<Undo | null>(null);
  const [error, setError] = useState("");

  async function run(url: string, method: "POST" | "PUT" | "DELETE", body: unknown, next: (data: { ids?: string[] }) => Undo | null) {
    setBusy(true);
    setError("");
    const r = await send<{ ids?: string[] }>(url, method, body);
    setBusy(false);
    if (!r.ok) return setError(r.error);
    setUndo(next(r.data ?? {}));
    router.refresh();
  }

  const markPast = () => run(`/api/org/plans/${planId}/past`, "POST", undefined, (d) => ({ kind: "marked", ids: d.ids ?? [] }));
  const shift = () => run(`/api/org/plans/${planId}`, "PUT", { startDate: thisWeek }, () => ({ kind: "shifted", from: startDate, to: thisWeek }));
  const revert = () => {
    if (!undo) return;
    if (undo.kind === "marked") run(`/api/org/plans/${planId}/past`, "DELETE", { ids: undo.ids }, () => null);
    else run(`/api/org/plans/${planId}`, "PUT", { startDate: undo.from }, () => null);
  };

  if (undo) {
    return (
      <div className="mb-4 flex flex-wrap items-center gap-x-3 gap-y-1 rounded-lg bg-emerald-50 px-4 py-2.5 text-sm text-emerald-800">
        <span>
          {undo.kind === "marked"
            ? `${undo.ids.length} konu işlendi sayıldı.`
            : `Plan artık ${fmt(undo.to)} haftasından başlıyor; konular bu haftadan itibaren yeniden dağıtıldı.`}
        </span>
        <button type="button" className="font-medium underline underline-offset-2" disabled={busy} onClick={revert}>Geri al</button>
        <button type="button" className="ml-auto text-[13px] text-emerald-700 hover:underline" onClick={() => setUndo(null)}>Tamam</button>
        {error && <span className="basis-full text-red-700">{error}</span>}
      </div>
    );
  }
  if (!show) return null;
  return (
    <div className="mb-4 rounded-lg bg-amber-50 px-4 py-3 text-sm text-amber-900 ring-1 ring-amber-200">
      <p className="font-semibold">Plan {fmt(startDate)} haftasında başladı; bugüne kadar planlı {due} konudan hiçbiri işaretlenmedi.</p>
      <p className="mt-0.5 text-[13px] text-amber-800">
        Konular yoklamada işaretlenmediyse plan geride görünür. İşlendiyse toplu işaretleyin; işlenmediyse kalan konuları bu haftadan başlatın.
      </p>
      <div className="mt-2.5 flex flex-wrap gap-2">
        <button type="button" className="btn-primary" disabled={busy} onClick={markPast}>Bugüne kadarkileri işlendi say</button>
        <button type="button" className="btn-secondary" disabled={busy} onClick={shift}>Konuları {fmt(thisWeek)} haftasından başlat</button>
      </div>
      {error && <p className="mt-2 text-red-700">{error}</p>}
    </div>
  );
}
