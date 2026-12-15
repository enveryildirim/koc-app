"use client";
import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { addDays, ymd } from "@/shared/date";
import { send } from "@/shared/ui/request";
import { HOMEWORK_KIND_LABELS, type HomeworkKind } from "../labels";

type Values = { classroomId: string; subject: string; title: string; description: string; dueDate: string; kind: HomeworkKind };

/** Yeni ödev oluşturma veya mevcut ödevi düzenleme formu. */
export default function HomeworkForm({
  classrooms,
  subjects,
  subjectsByClass,
  initial,
  homeworkId,
  onDone,
  kinds,
}: {
  classrooms: { id: string; name: string }[];
  /** Ders seçenekleri; `subjectsByClass` verilmişse kullanılmaz */
  subjects: string[];
  /** Sınıfın dersleri (ders kaydından): ders yalnızca seçili sınıfın derslerinden seçilir */
  subjectsByClass?: Record<string, string[]>;
  initial?: Partial<Values>;
  homeworkId?: string;
  onDone?: () => void;
  /** Yeni kayıtta seçilebilen türler (ör. ödev ve performans görevi); tek tür ya da düzenlemede seçim gösterilmez. */
  kinds?: HomeworkKind[];
}) {
  const router = useRouter();
  /** Sınıfın dersleri; düzenlenen eski ödevin dersi listede yoksa o da seçenek olur. */
  const optionsFor = (classroomId: string) => {
    const list = subjectsByClass ? subjectsByClass[classroomId] ?? [] : subjects;
    return initial?.subject && !list.includes(initial.subject) && (homeworkId || classroomId === initial.classroomId) ? [initial.subject, ...list] : list;
  };
  const firstClass = initial?.classroomId ?? classrooms[0]?.id ?? "";
  const [v, setV] = useState<Values>({
    classroomId: firstClass,
    subject: initial?.subject ?? optionsFor(firstClass)[0] ?? "",
    title: initial?.title ?? "",
    description: initial?.description ?? "",
    dueDate: initial?.dueDate ?? addDays(ymd(), 7),
    kind: initial?.kind ?? "HOMEWORK",
  });
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const set = (k: keyof Values) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) =>
    setV({ ...v, [k]: e.target.value });

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setMsg(null);
    const r = await send<{ students?: number }>(
      homeworkId ? `/api/org/homework/${homeworkId}` : "/api/org/homework",
      homeworkId ? "PUT" : "POST",
      homeworkId ? { classroomId: v.classroomId, subject: v.subject, title: v.title, description: v.description, dueDate: v.dueDate } : v,
    );
    setBusy(false);
    if (!r.ok) return setMsg({ ok: false, text: r.error });
    if (homeworkId) {
      setMsg({ ok: true, text: "Ödev güncellendi." });
      router.refresh();
      onDone?.();
    } else {
      setMsg({ ok: true, text: `${HOMEWORK_KIND_LABELS[v.kind]} oluşturuldu ve ${r.data.students} öğrenciye atandı.` });
      setV({ ...v, title: "", description: "" });
      router.refresh();
    }
  }

  return (
    <form onSubmit={submit} className="grid grid-cols-1 gap-3 md:grid-cols-2">
      {!homeworkId && kinds && kinds.length > 1 && (
        <fieldset className="md:col-span-2">
          <legend className="label">Tür</legend>
          <div className="mt-1 flex flex-wrap gap-4 text-sm">
            {kinds.map((k) => (
              <label key={k} className="flex items-center gap-1.5">
                <input type="radio" name="kind" value={k} checked={v.kind === k} onChange={() => setV({ ...v, kind: k })} />
                {HOMEWORK_KIND_LABELS[k]}
              </label>
            ))}
          </div>
        </fieldset>
      )}
      {!homeworkId && (
        <div>
          <label className="label">Sınıf</label>
          <select
            className="input"
            value={v.classroomId}
            onChange={(e) => {
              const opts = optionsFor(e.target.value);
              setV({ ...v, classroomId: e.target.value, subject: opts.includes(v.subject) ? v.subject : opts[0] ?? "" });
            }}
            required
          >
            {classrooms.map((c) => (
              <option key={c.id} value={c.id}>{c.name}</option>
            ))}
          </select>
        </div>
      )}
      <div>
        <label className="label">Ders</label>
        {optionsFor(v.classroomId).length ? (
          <select className="input" value={v.subject} onChange={set("subject")} required>
            {optionsFor(v.classroomId).map((s) => (
              <option key={s} value={s}>{s}</option>
            ))}
          </select>
        ) : (
          <p className="pt-2 text-sm text-amber-700">
            Bu sınıfın dersi yok.{" "}
            {subjectsByClass && <Link href={`/kurum/dersler?class=${v.classroomId}&new=1`} className="font-medium text-brand-600 hover:underline">Dersler sayfasında ekleyin</Link>}
          </p>
        )}
      </div>
      <div className={homeworkId ? "" : "md:col-span-2"}>
        <label className="label">Başlık</label>
        <input className="input" value={v.title} onChange={set("title")} placeholder="Ör. Üslü ifadeler – 40 soru" required />
      </div>
      <div className="md:col-span-2">
        <label className="label">Açıklama</label>
        <textarea className="input" rows={2} value={v.description} onChange={set("description")} />
      </div>
      <div>
        <label className="label">Teslim tarihi</label>
        <input type="date" className="input" value={v.dueDate} onChange={set("dueDate")} required />
      </div>
      <div className="flex items-end gap-3">
        <button className="btn-primary" disabled={busy || (!homeworkId && !classrooms.length) || !v.subject}>
          {busy ? "Kaydediliyor…" : homeworkId ? "Değişiklikleri kaydet" : v.kind === "PERFORMANCE_TASK" ? "Görevi kaydet" : "Ödevi ver"}
        </button>
        {msg && <span className={`text-sm ${msg.ok ? "text-emerald-700" : "text-red-700"}`}>{msg.text}</span>}
      </div>
    </form>
  );
}
