"use client";
import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { addDays, fmtDay, ymd } from "@/shared/date";
import { send } from "@/shared/ui/request";
import { MEMORIZATION_STATUS, isMemorizationDebt } from "../labels";

type Part = { id: string; title: string; subject: string; planTopic: string; due: string };
type Student = { id: string; name: string; studentNo: string; cells: string[] };
type Topics = { subject: string; items: { id: string; topic: string; unit: string; endWeek: string }[] }[];

/** Hücreye tıklandıkça sıradaki durum: dinlenmedi → verdi → eksik → veremedi → dinlenmedi. */
const NEXT: Record<string, string> = { PENDING: "DONE", DONE: "PARTIAL", PARTIAL: "NOT_DONE", NOT_DONE: "PENDING" };
const SHORT: Record<string, string> = { DONE: "✓", PARTIAL: "½", NOT_DONE: "✗", PENDING: "·" };

/**
 * Ezber çizelgesi: satırda öğrenci, sütunda ezber parçası. Hücreye tıklamak durumu değiştirir ve hemen kaydeder.
 * Teslimi geçmiş, verilmemiş parça gecikmiştir (kırmızı çerçeve); geç verilince "verdi" olur ve gecikme kalkar.
 */
export default function MemorizationSheet({
  classroomId,
  parts,
  students: initial,
  today,
  subjects,
  topics,
  detailBase,
}: {
  classroomId: string;
  parts: Part[];
  students: Student[];
  today: string;
  subjects: string[];
  topics: Topics;
  /** Parçanın ayrıntı (not, toplu işaretleme) sayfasının adres öneki; sonuna parça kimliği eklenir */
  detailBase: string;
}) {
  const router = useRouter();
  const [students, setStudents] = useState(initial);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState<string | null>(null);

  async function cycle(studentId: string, index: number) {
    const part = parts[index];
    const current = students.find((s) => s.id === studentId)?.cells[index] ?? "PENDING";
    const status = NEXT[current] ?? "DONE";
    const key = `${studentId}/${part.id}`;
    if (busy) return;
    setBusy(key);
    setError("");
    const put = (value: string) =>
      setStudents((list) => list.map((s) => (s.id === studentId ? { ...s, cells: s.cells.map((c, i) => (i === index ? value : c)) } : s)));
    put(status);
    const r = await send(`/api/org/homework/${part.id}/statuses`, "PATCH", { updates: [{ studentId, status }] });
    setBusy(null);
    if (!r.ok) {
      put(current);
      setError(r.error);
    } else router.refresh();
  }

  return (
    <div className="space-y-4">
      <AddPart classroomId={classroomId} subjects={subjects} topics={topics} />
      {error && <p className="text-sm text-red-700">{error}</p>}
      {parts.length === 0 ? (
        <p className="card p-4 text-sm text-lead">Bu grupta henüz ezber parçası yok. Yukarıdan ilk parçayı ekleyin.</p>
      ) : (
        <div className="card overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-rule text-left text-xs text-lead">
                <th className="sticky left-0 bg-surface px-3 py-2 font-medium">Öğrenci</th>
                {parts.map((p) => (
                  <th key={p.id} className="min-w-24 px-2 py-2 text-center font-medium">
                    <Link href={`${detailBase}${p.id}`} className="block leading-tight text-graphite hover:text-brand-600" title={p.planTopic || p.title}>
                      {p.title}
                    </Link>
                    <span className={`block text-[11px] font-normal ${p.due < today ? "text-lead" : "text-brand-600"}`}>{fmtDay(p.due)}</span>
                  </th>
                ))}
                <th className="px-3 py-2 text-right font-medium">Verdi</th>
                <th className="px-3 py-2 text-right font-medium">Geciken</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-rule/70">
              {students.map((s) => {
                const debts = s.cells.filter((c, i) => isMemorizationDebt(c, parts[i].due, today)).length;
                return (
                  <tr key={s.id}>
                    <td className="sticky left-0 bg-surface px-3 py-1.5">
                      {s.name}
                      <span className="ml-1 text-xs text-lead">{s.studentNo}</span>
                    </td>
                    {s.cells.map((c, i) => {
                      const debt = isMemorizationDebt(c, parts[i].due, today);
                      const st = MEMORIZATION_STATUS[c] ?? MEMORIZATION_STATUS.PENDING;
                      return (
                        <td key={parts[i].id} className="px-1 py-1 text-center">
                          <button
                            type="button"
                            onClick={() => cycle(s.id, i)}
                            disabled={busy !== null}
                            aria-label={`${s.name}, ${parts[i].title}: ${st.label}${debt ? " (gecikmiş)" : ""}`}
                            title={`${st.label}${debt ? " · gecikmiş" : ""} (değiştirmek için tıklayın)`}
                            className={`h-8 w-full min-w-10 rounded-md text-sm font-semibold ${st.cls} ${debt ? "ring-2 ring-red-500" : ""} ${busy === `${s.id}/${parts[i].id}` ? "opacity-50" : ""}`}
                          >
                            {SHORT[c] ?? "·"}
                          </button>
                        </td>
                      );
                    })}
                    <td className="px-3 py-1.5 text-right tabular-nums">{s.cells.filter((c) => c === "DONE").length}/{parts.length}</td>
                    <td className={`px-3 py-1.5 text-right tabular-nums ${debts ? "font-semibold text-red-700" : "text-lead"}`}>{debts || "–"}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          <p className="border-t border-rule px-3 py-2 text-xs text-lead">
            ✓ verdi · ½ eksik · ✗ veremedi · · dinlenmedi. Kırmızı çerçeve: teslim günü geçmiş, verilmemiş parça (gecikmiş).
          </p>
        </div>
      )}
    </div>
  );
}

/** Ezber parçası ekleme: ders, isteğe bağlı plan konusu (seçilince başlık ve teslim günü dolar), başlık, teslim günü. */
function AddPart({ classroomId, subjects, topics }: { classroomId: string; subjects: string[]; topics: Topics }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [subject, setSubject] = useState(subjects[0] ?? "");
  const [planItemId, setPlanItemId] = useState("");
  const [title, setTitle] = useState("");
  const [dueDate, setDueDate] = useState(addDays(ymd(), 7));
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const items = topics.find((t) => t.subject === subject)?.items ?? [];

  function pickTopic(id: string) {
    setPlanItemId(id);
    const item = items.find((i) => i.id === id);
    if (!item) return;
    setTitle(item.topic.slice(0, 200));
    // Konunun son haftasının cuması
    setDueDate(addDays(item.endWeek, 4));
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setMsg(null);
    const r = await send<{ students: number }>("/api/org/homework", "POST", {
      kind: "MEMORIZATION",
      classroomId,
      subject,
      title,
      description: "",
      dueDate,
      planItemId: planItemId || null,
    });
    setBusy(false);
    if (!r.ok) return setMsg({ ok: false, text: r.error });
    setMsg({ ok: true, text: `Parça eklendi, ${r.data.students} öğrenciye atandı.` });
    setTitle("");
    setPlanItemId("");
    router.refresh();
  }

  return (
    <div className="card px-4 py-2.5">
      <div className="flex items-center justify-between">
        <h2 className="card-title">Ezber parçası</h2>
        <button type="button" className="btn-secondary" onClick={() => setOpen(!open)}>{open ? "Kapat" : "+ Parça ekle"}</button>
      </div>
      {open && (
        <form onSubmit={submit} className="mt-3 grid grid-cols-1 gap-3 md:grid-cols-2">
          <div>
            <label className="label" htmlFor="mem-subject">Ders</label>
            <select id="mem-subject" className="input" value={subject} onChange={(e) => { setSubject(e.target.value); setPlanItemId(""); }}>
              {subjects.map((s) => <option key={s}>{s}</option>)}
            </select>
          </div>
          <div>
            <label className="label" htmlFor="mem-topic">Plan konusu (isteğe bağlı)</label>
            <select id="mem-topic" className="input" value={planItemId} onChange={(e) => pickTopic(e.target.value)} disabled={!items.length}>
              <option value="">{items.length ? "Plandan seçin…" : "Bu dersin planı yok"}</option>
              {items.map((i) => <option key={i.id} value={i.id}>{fmtDay(i.endWeek)} · {i.topic}</option>)}
            </select>
          </div>
          <div>
            <label className="label" htmlFor="mem-title">Parça</label>
            <input id="mem-title" className="input" value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Ör. Mülk sûresi 1–10" required maxLength={200} />
          </div>
          <div>
            <label className="label" htmlFor="mem-due">Teslim günü</label>
            <input id="mem-due" type="date" className="input" value={dueDate} onChange={(e) => setDueDate(e.target.value)} required />
          </div>
          <div className="flex items-center gap-3 md:col-span-2">
            <button className="btn-primary" disabled={busy || !subject}>{busy ? "Ekleniyor…" : "Parçayı ekle"}</button>
            {msg && <span className={`text-sm ${msg.ok ? "text-emerald-700" : "text-red-700"}`}>{msg.text}</span>}
          </div>
        </form>
      )}
    </div>
  );
}
