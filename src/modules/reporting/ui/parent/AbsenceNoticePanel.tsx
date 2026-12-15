"use client";
/**
 * Yoklama ekranında "Gelmeyenler: veliye bildir" (kurum türleri planı, 3.2). Öğrenci başına tek mesaj: o gün
 * gelmediği dersler. WhatsApp ya da kopyalama ile gönderilir, bildirildi kaydı tutulur.
 */
import { useState } from "react";
import { absenceNoticeMessage } from "../../absence-notice";
import { fmtDateTime } from "@/shared/date";
import { waPhone } from "@/shared/phone";
import { send } from "@/shared/ui/request";

export type AbsenceNoticeItem = {
  id: string;
  name: string;
  className: string;
  parentName: string;
  parentPhone: string;
  lessons: { startTime: string; subject: string }[];
  notice: { channel: string; sentAt: string } | null;
};

const CHANNEL_LABELS: Record<string, string> = { WHATSAPP: "WhatsApp", COPY: "kopyalandı", MANUAL: "elle" };
const time = (iso: string) => fmtDateTime(iso, { hour: "2-digit", minute: "2-digit" });

export default function AbsenceNoticePanel({ date, today, institution, rows: initial }: { date: string; today: string; institution: string; rows: AbsenceNoticeItem[] }) {
  const [rows, setRows] = useState(initial);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState("");
  const pending = rows.filter((r) => !r.notice).length;

  const messageOf = (r: AbsenceNoticeItem) =>
    absenceNoticeMessage({ parentName: r.parentName, studentName: r.name, date, today, lessons: r.lessons, institution });

  async function mark(r: AbsenceNoticeItem, channel: "WHATSAPP" | "COPY" | "MANUAL" | null) {
    setBusy(r.id);
    setError("");
    const body = channel ? { action: "sent", date, channel, studentId: r.id, message: messageOf(r) } : { action: "unsent", date, studentId: r.id };
    const res = await send<{ notice: AbsenceNoticeItem["notice"] }>("/api/org/absence-notices", "POST", body);
    setBusy(null);
    if (!res.ok) return setError(res.error);
    setRows((list) => list.map((x) => (x.id === r.id ? { ...x, notice: res.data.notice } : x)));
  }

  function whatsapp(r: AbsenceNoticeItem) {
    const phone = waPhone(r.parentPhone);
    const text = encodeURIComponent(messageOf(r));
    window.open(phone ? `https://wa.me/${phone}?text=${text}` : `https://wa.me/?text=${text}`, "_blank", "noopener");
    void mark(r, "WHATSAPP");
  }

  async function copy(r: AbsenceNoticeItem) {
    try {
      await navigator.clipboard.writeText(messageOf(r));
    } catch {
      return setError("Mesaj kopyalanamadı.");
    }
    void mark(r, "COPY");
  }

  return (
    <section aria-labelledby="veliye-bildir" className="mb-6">
      <div className="mb-2 flex flex-wrap items-baseline justify-between gap-2">
        <h2 id="veliye-bildir" className="text-sm font-semibold text-lead">Gelmeyenler: veliye bildir</h2>
        <span className={`text-sm ${pending ? "text-amber-800" : "text-lead"}`}>
          {pending ? `${pending} veliye bildirilmedi` : "Bütün velilere bildirildi"}
        </span>
      </div>
      {error && <p role="alert" className="mb-2 text-sm text-red-700">{error}</p>}
      <ul className="divide-y divide-rule/70 border-y border-rule/70 text-sm">
        {rows.map((r) => (
          <li key={r.id} className="flex flex-wrap items-center gap-x-4 gap-y-1.5 py-2.5">
            <div className="min-w-0 flex-1">
              <p>
                <span className="font-semibold">{r.name}</span> <span className="text-lead">{r.className}</span>
              </p>
              <p className="text-[13px] text-lead">
                {r.lessons.map((l) => `${l.startTime} ${l.subject}`).join(", ")}
                {" · "}
                {r.parentPhone ? `${r.parentName || "Veli"} ${r.parentPhone}` : <span className="text-amber-800">Veli telefonu yok</span>}
              </p>
            </div>
            {r.notice ? (
              <div className="flex items-center gap-2">
                <span className="text-[13px] text-emerald-800">
                  Bildirildi {time(r.notice.sentAt)}{CHANNEL_LABELS[r.notice.channel] ? ` (${CHANNEL_LABELS[r.notice.channel]})` : ""}
                </span>
                <button type="button" className="btn-secondary px-2.5 py-1 text-xs" disabled={busy === r.id} onClick={() => mark(r, null)}>Geri al</button>
              </div>
            ) : (
              <div className="flex items-center gap-2">
                <button type="button" className="btn-primary px-2.5 py-1 text-xs" disabled={busy === r.id} onClick={() => whatsapp(r)}>WhatsApp’tan gönder</button>
                <button type="button" className="btn-secondary px-2.5 py-1 text-xs" disabled={busy === r.id} onClick={() => copy(r)}>Kopyala</button>
                <button type="button" className="btn-secondary px-2.5 py-1 text-xs" disabled={busy === r.id} onClick={() => mark(r, "MANUAL")} title="Telefonla ya da başka yolla bildirdiyseniz">Bildirildi</button>
              </div>
            )}
          </li>
        ))}
      </ul>
    </section>
  );
}
