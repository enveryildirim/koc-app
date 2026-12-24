"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { send } from "@/shared/ui/request";
import { useLeaveWarning } from "@/shared/ui/useLeaveWarning";
import { ATTENDANCE } from "@/modules/schedule";

import LateMinutesInput, { attendanceLateMinutes } from "./LateMinutesInput";

type Stu = { id: string; no: string; name: string };

export default function AttendanceForm({
  students,
  initial,
  initialLateMinutes,
  target,
  date,
  backHref,
  deletable,
}: {
  students: Stu[];
  initial: Record<string, string>;
  initialLateMinutes: Record<string, number | null>;
  /** API'ye gönderilecek ders kimliği */
  target: { slotId?: string; sessionId?: string };
  date: string;
  backHref: string;
  /** Ek ders ise oturum silinebilir */
  deletable?: string;
}) {
  const router = useRouter();
  const [st, setSt] = useState<Record<string, string>>(() =>
    Object.fromEntries(students.map((s) => [s.id, initial[s.id] ?? "PRESENT"])),
  );
  const [minutes, setMinutes] = useState<Record<string, string>>(() =>
    Object.fromEntries(Object.entries(initialLateMinutes).map(([id, value]) => [id, value === null ? "" : String(value)])),
  );
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");
  const [saved, setSaved] = useState(false);
  const counts = Object.values(st).reduce<Record<string, number>>((a, s) => ({ ...a, [s]: (a[s] ?? 0) + 1 }), {});

  // Kaydedilmemiş işaret: başlangıçtaki durumdan farklı bir öğrenci ya da gecikme süresi
  const dirty = !saved && students.some((s) => st[s.id] !== (initial[s.id] ?? "PRESENT")
    || (st[s.id] === "LATE" && (minutes[s.id] ?? "") !== String(initialLateMinutes[s.id] ?? "")));
  useLeaveWarning(dirty, "Yoklama kaydedilmedi. Sayfadan çıkarsanız işaretler silinir. Çıkılsın mı?");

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
    if (dirty) router.replace(backHref);
    else router.push(backHref);
    router.refresh();
  }

  return (
    <div className="card overflow-hidden">
      <div className="flex flex-wrap items-center gap-2 border-b border-rule p-4">
        {!Object.keys(initial).length && <span className="text-xs text-lead">Kaydedilmemiş taslak</span>}
        {Object.entries(ATTENDANCE).map(([k, v]) => (
          <span key={k} className={`badge px-3 py-1 text-sm ${v.cls}`}>{v.label}: {counts[k] ?? 0}</span>
        ))}
        <button className="btn-secondary ml-auto" onClick={() => setSt(Object.fromEntries(students.map((s) => [s.id, "PRESENT"])))}>
          Tümü geldi
        </button>
      </div>
      <ul className="divide-y divide-rule/70">
        {students.map((s, i) => (
          <li key={s.id} className="flex flex-wrap items-center gap-3 px-4 py-2.5">
            <span className="w-6 text-right text-xs text-lead">{i + 1}</span>
            <span className="w-14 num text-xs text-lead">{s.no}</span>
            <span className="min-w-40 flex-1 font-medium">{s.name}</span>
            <div className="flex gap-1">
              {Object.entries(ATTENDANCE).map(([k, v]) => (
                <button
                  key={k}
                  onClick={() => setSt({ ...st, [s.id]: k })}
                  className={`rounded-md px-2.5 py-1 text-xs font-semibold ${st[s.id] === k ? v.cls + " ring-2 ring-current" : "text-lead ring-1 ring-rule hover:text-graphite/90"}`}
                >
                  {v.label}
                </button>
              ))}
            </div>
            {st[s.id] === "LATE" && <LateMinutesInput name={s.name} value={minutes[s.id] ?? ""} onChange={(value) => setMinutes((current) => ({ ...current, [s.id]: value }))} />}
          </li>
        ))}
        {students.length === 0 && <li className="p-8 text-center text-sm text-lead">Bu sınıfta öğrenci yok.</li>}
      </ul>
      <div className="flex flex-wrap items-center gap-2 border-t border-rule p-4">
        {deletable && (
          <button
            className="btn-danger"
            disabled={busy}
            onClick={async () => {
              if (!confirm("Bu ders ve yoklaması silinsin mi?")) return;
              await send(`/api/org/attendance/${deletable}`, "DELETE");
              router.push(backHref);
              router.refresh();
            }}
          >
            Dersi sil
          </button>
        )}
        {msg && <span className="text-sm text-red-700">{msg}</span>}
        <button className="btn-secondary ml-auto" onClick={() => router.push(backHref)}>Vazgeç</button>
        <button className="btn-primary" disabled={busy || !students.length} onClick={save}>
          {busy ? "Kaydediliyor…" : "Yoklamayı kaydet"}
        </button>
      </div>
    </div>
  );
}
