"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { send } from "@/shared/ui/request";
import { useLeaveWarning } from "@/shared/ui/useLeaveWarning";
import { ATTENDANCE } from "../labels";

import LateMinutesInput, { attendanceLateMinutes } from "./LateMinutesInput";

type Stu = { id: string; no: string; name: string; guest?: string | null };

const OTHER = ["LATE", "EXCUSED"] as const;

/**
 * Telefon için yoklama: herkes "Geldi" varsayılır. Satıra dokunmak Geldi ↔ Gelmedi değiştirir;
 * Geç ve İzinli sağdaki küçük düğmelerle seçilir. Kaydet düğmesi ekranın altında sabit durur.
 */
export default function QuickAttendance({
  students,
  initial,
  initialLateMinutes,
  target,
  date,
  doneHref,
}: {
  students: Stu[];
  initial: Record<string, string>;
  initialLateMinutes: Record<string, number | null>;
  target: { slotId?: string; sessionId?: string };
  date: string;
  doneHref: string;
}) {
  const router = useRouter();
  const [st, setSt] = useState<Record<string, string>>(() => Object.fromEntries(students.map((s) => [s.id, initial[s.id] ?? "PRESENT"])));
  const [minutes, setMinutes] = useState<Record<string, string>>(() =>
    Object.fromEntries(Object.entries(initialLateMinutes).map(([id, value]) => [id, value === null ? "" : String(value)])),
  );
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");
  const [saved, setSaved] = useState(false);
  const absent = Object.values(st).filter((v) => v === "ABSENT").length;
  const other = Object.values(st).filter((v) => v === "LATE" || v === "EXCUSED").length;

  // Kaydedilmemiş işaret: başlangıçtaki durumdan farklı bir öğrenci ya da gecikme süresi
  const dirty = !saved && students.some((s) => st[s.id] !== (initial[s.id] ?? "PRESENT")
    || (st[s.id] === "LATE" && (minutes[s.id] ?? "") !== String(initialLateMinutes[s.id] ?? "")));
  useLeaveWarning(dirty, "Yoklama kaydedilmedi. Sayfadan çıkarsanız işaretler silinir. Çıkılsın mı?");

  const set = (id: string, v: string) => setSt((p) => ({ ...p, [id]: p[id] === v ? "PRESENT" : v }));

  async function save() {
    const lateMinutes = attendanceLateMinutes(st, minutes);
    if (!lateMinutes) return setMsg("Gecikme süresini pozitif tam dakika olarak girin.");
    setBusy(true);
    setMsg("");
    const r = await send("/api/org/attendance", "POST", { ...target, date, statuses: st, lateMinutes });
    setBusy(false);
    if (!r.ok) return setMsg(r.error);
    setSaved(true);
    // Uyarının geçmişe eklediği koruma adımının yerine geçer; geri tuşu forma iki kez dönmez
    if (dirty) router.replace(doneHref);
    else router.push(doneHref);
    router.refresh();
  }

  return (
    <section id="ders-yoklama" className="card scroll-mt-20">
      <div className="flex items-center justify-between border-b border-rule/70 px-3.5 py-2.5">
        <h2 className="card-title">Yoklama</h2>
        <span className="text-[13px] text-lead">{Object.keys(initial).length ? "Gelmeyene dokunun" : "Taslak · Gelmeyene dokunun"}</span>
      </div>
      <ul className="divide-y divide-rule/70">
        {students.map((s) => {
          const v = st[s.id];
          return (
            <li key={s.id} className={`flex flex-wrap items-stretch ${v === "ABSENT" ? "bg-red-50" : ""}`}>
              <button className="min-w-0 flex-1 px-3.5 py-3 text-left active:bg-paper" onClick={() => set(s.id, "ABSENT")}>
                <span className={`block font-medium ${v === "ABSENT" ? "text-red-700 line-through decoration-red-300" : ""}`}>{s.name}</span>
                <span className="text-[12.5px] text-lead">
                  <span className="num">{s.no}</span>
                  {s.guest && <span> · {s.guest}</span>}
                  {v !== "PRESENT" && <span className="font-semibold"> · {ATTENDANCE[v]?.label}{v === "LATE" && minutes[s.id] && ` · ${minutes[s.id]} dk`}</span>}
                </span>
              </button>
              <div className="flex items-center gap-1 pr-2.5">
                {OTHER.map((k) => (
                  <button
                    key={k}
                    onClick={() => set(s.id, k)}
                    className={`rounded-md px-2 py-1.5 text-xs font-semibold ${v === k ? ATTENDANCE[k].cls + " ring-2 ring-current" : "text-lead ring-1 ring-rule"}`}
                  >
                    {k === "LATE" ? "Geç" : "İzinli"}
                  </button>
                ))}
              </div>
              {v === "LATE" && <LateMinutesInput name={s.name} value={minutes[s.id] ?? ""} onChange={(value) => setMinutes((current) => ({ ...current, [s.id]: value }))} />}
            </li>
          );
        })}
        {students.length === 0 && <li className="p-6 text-center text-sm text-lead">Bu sınıfta öğrenci yok.</li>}
      </ul>
      <div className="sticky bottom-0 flex items-center gap-3 rounded-b-lg border-t border-rule bg-surface px-3.5 py-3">
        <span className="text-sm text-lead">
          <span className="num font-semibold text-graphite">{students.length - absent - other}</span> geldi
          {absent > 0 && <>, <span className="num font-semibold text-red-700">{absent}</span> gelmedi</>}
          {other > 0 && <>, <span className="num">{other}</span> geç/izinli</>}
        </span>
        {msg && <span className="text-sm text-red-700">{msg}</span>}
        <button className="btn-primary ml-auto px-5 py-2.5" disabled={busy || !students.length} onClick={save}>
          {busy ? "Kaydediliyor…" : "Kaydet"}
        </button>
      </div>
    </section>
  );
}
