"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { addDays, ymd } from "@/shared/date";
import { send } from "@/shared/ui/request";
import { HOMEWORK_KIND_LABELS, itemLines, type HomeworkKind } from "../labels";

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
  subjectOptional = false,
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
  /** Ders boş bırakılabilir (yönetici); öğretmen yalnızca kendi dersine ödev verir. */
  subjectOptional?: boolean;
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
  /** Yapılacaklar: her satır bir madde (yalnızca yeni ödevde; sonra ödevin sayfasında düzenlenir) */
  const [items, setItems] = useState("");
  const [picking, setPicking] = useState(false);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const set = (k: keyof Values) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) =>
    setV({ ...v, [k]: e.target.value });

  /** Öğrenci seçimi sınıfa aittir: sınıf değişince liste yeniden okunur, seçim boşalır. */
  const [students, setStudents] = useState<{ id: string; name: string; studentNo: string }[] | null>(null);
  const [listError, setListError] = useState("");
  const [picked, setPicked] = useState<string[]>([]);
  useEffect(() => {
    if (!picking || !v.classroomId || (!v.subject && !subjectOptional)) return;
    let stale = false;
    send<{ students: { id: string; name: string; studentNo: string }[] }>(`/api/org/homework/students?${new URLSearchParams({ class: v.classroomId, subject: v.subject })}`, "GET").then((r) => {
      if (stale) return;
      setStudents(r.ok ? r.data.students : null);
      setListError(r.ok ? "" : r.error);
    });
    return () => { stale = true; };
  }, [picking, v.classroomId, v.subject, subjectOptional]);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setMsg(null);
    const r = await send<{ students?: number }>(
      homeworkId ? `/api/org/homework/${homeworkId}` : "/api/org/homework",
      homeworkId ? "PUT" : "POST",
      homeworkId ? { classroomId: v.classroomId, subject: v.subject, title: v.title, description: v.description, dueDate: v.dueDate } : { ...v, items: itemLines(items), ...(picking ? { studentIds: picked } : {}) },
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
      setItems("");
      setPicked([]);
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
              setPicked([]);
              setStudents(null);
              setV({ ...v, classroomId: e.target.value, subject: opts.includes(v.subject) || (!v.subject && subjectOptional && optionsFor(v.classroomId).length) ? v.subject : opts[0] ?? "" });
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
        {subjectOptional || optionsFor(v.classroomId).length ? (
          <select className="input" value={v.subject} onChange={set("subject")} required={!subjectOptional}>
            {subjectOptional && <option value="">Ders yok</option>}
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
        {subjectOptional && subjectsByClass && v.classroomId && !optionsFor(v.classroomId).length && (
          <p className="mt-1 text-[12.5px] text-amber-800">
            Bu sınıfa henüz ders eklenmemiş. <Link href={`/kurum/dersler?class=${v.classroomId}`} className="font-medium text-brand-600 hover:underline">Ders ekle</Link>
          </p>
        )}
      </div>
      {!homeworkId && (
        <fieldset className="md:col-span-2">
          <legend className="label">Kime</legend>
          <div className="mt-1 flex flex-wrap gap-4 text-sm">
            <label className="flex items-center gap-1.5">
              <input type="radio" name="assignee" checked={!picking} onChange={() => setPicking(false)} />
              Bütün sınıf
            </label>
            <label className="flex items-center gap-1.5">
              <input type="radio" name="assignee" checked={picking} onChange={() => setPicking(true)} />
              Seçtiğim öğrenciler{picking && picked.length > 0 && ` (${picked.length})`}
            </label>
          </div>
          {picking && (listError ? (
            <p className="mt-2 text-sm text-red-700">{listError}</p>
          ) : !students ? (
            <p className="mt-2 text-sm text-lead">Öğrenciler yükleniyor…</p>
          ) : !students.length ? (
            <p className="mt-2 text-sm text-amber-700">Bu sınıfta öğrenci yok.</p>
          ) : (
            <ul className="mt-2 grid max-h-64 gap-x-4 overflow-y-auto rounded-lg px-3 py-1.5 ring-1 ring-rule sm:grid-cols-2 lg:grid-cols-3">
              {students.map((s) => (
                <li key={s.id}>
                  <label className="flex items-center gap-2 py-1.5 text-sm">
                    <input
                      type="checkbox"
                      checked={picked.includes(s.id)}
                      onChange={(e) => setPicked(e.target.checked ? [...picked, s.id] : picked.filter((id) => id !== s.id))}
                    />
                    <span className="min-w-0 truncate">{s.name} <span className="num text-xs text-lead">{s.studentNo}</span></span>
                  </label>
                </li>
              ))}
            </ul>
          ))}
        </fieldset>
      )}
      <div className={homeworkId ? "" : "md:col-span-2"}>
        <label className="label">Başlık</label>
        <input className="input" value={v.title} onChange={set("title")} placeholder="Ör. Üslü ifadeler – 40 soru" required />
      </div>
      <div className="md:col-span-2">
        <label className="label">Açıklama</label>
        <textarea className="input" rows={2} value={v.description} onChange={set("description")} />
      </div>
      {!homeworkId && (
        <div className="md:col-span-2">
          <label className="label" htmlFor="homework-items">Yapılacaklar (isteğe bağlı)</label>
          <textarea id="homework-items" className="input" rows={4} value={items} onChange={(e) => setItems(e.target.value)} placeholder={"Her satıra bir madde, ör.\nKonu araştırması\nTaslak çizim"} />
          <p className="mt-1 text-[12.5px] text-lead">Kontrol günü her öğrenci için madde madde işaretlenir; bitmeyen iş sonraki haftaya devam ettirilebilir.</p>
        </div>
      )}
      <div>
        <label className="label">Teslim tarihi</label>
        <input type="date" className="input" value={v.dueDate} onChange={set("dueDate")} required />
      </div>
      <div className="flex items-end gap-3">
        <button className="btn-primary" disabled={busy || (!homeworkId && !classrooms.length) || (!v.subject && !subjectOptional) || (picking && !picked.length)}>
          {busy ? "Kaydediliyor…" : homeworkId ? "Değişiklikleri kaydet" : v.kind === "PERFORMANCE_TASK" ? "Görevi kaydet" : "Ödevi ver"}
        </button>
        {msg && <span className={`text-sm ${msg.ok ? "text-emerald-700" : "text-red-700"}`}>{msg.text}</span>}
      </div>
    </form>
  );
}
