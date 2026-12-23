"use client";
import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { addDays, fmtDay, ymd } from "@/shared/date";
import { send } from "@/shared/ui/request";
import { itemLines } from "../labels";

type Student = { id: string; name: string; finished: boolean; next: { id: string; due: string } | null };

const dayLabel = (day: string) => fmtDay(day, { day: "numeric", month: "long", weekday: "long" });

/**
 * İşi yeni teslim gününe devam ettirme. İşi bitmeyen öğrenciler seçili gelir; zaten devam edenler listede bağlantı olarak durur.
 * `hrefBase`: ödev sayfasının yolu (yönetim ya da öğretmen).
 */
export default function ContinueHomework({ homeworkId, dueDate, hasItems, students, hrefBase }: {
  homeworkId: string;
  /** Bu kontrolün teslim günü (YYYY-MM-DD) */
  dueDate: string;
  hasItems: boolean;
  students: Student[];
  hrefBase: string;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  /** Kullanıcı seçime dokunana kadar null: işaretlemeler değiştikçe varsayılan seçim de güncellenir */
  const [touched, setTouched] = useState<string[] | null>(null);
  const [custom, setCustom] = useState("");
  const [weeks, setWeeks] = useState(1);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const left = students.filter((s) => !s.next);
  const moved = new Map<string, { due: string; names: string[] }>();
  for (const { name, next } of students) if (next) moved.set(next.id, { due: next.due, names: [...(moved.get(next.id)?.names ?? []), name] });
  const picked = touched ? touched.filter((id) => left.some((s) => s.id === id)) : left.filter((s) => !s.finished || students.length === 1).map((s) => s.id);
  // Aynı haftanın günü korunur; teslim günü çoktan geçtiyse bugünden sayılır
  const after = (n: number) => { const d = addDays(dueDate, 7 * n); return d > ymd() ? d : addDays(ymd(), 7 * n); };
  const due = weeks ? after(weeks) : custom;

  async function submit() {
    setBusy(true);
    setError("");
    const r = await send<{ id: string }>(`/api/org/homework/${homeworkId}/continue`, "POST", { dueDate: due, studentIds: picked, items: itemLines(text) });
    setBusy(false);
    if (!r.ok) return setError(r.error);
    setOpen(false);
    setTouched(null);
    setText("");
    router.refresh();
  }

  const choice = (on: boolean) => `rounded-md px-3 py-1.5 text-sm font-semibold ring-1 ${on ? "bg-graphite text-surface ring-graphite" : "text-lead ring-rule hover:bg-paper"}`;

  return (
    <section className="card mt-4 p-4" aria-labelledby="devam-baslik">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 id="devam-baslik" className="card-title">Sonraki kontrole devam</h2>
          <p className="text-[13px] text-lead">
            {left.length ? `İş bitmediyse yeni tarih verin; ${hasItems ? "maddeler işaretleriyle geçer, " : ""}bu haftanın durumu burada kalır.` : "Bütün öğrenciler sonraki kontrole geçti."}
          </p>
        </div>
        {left.length > 0 && <button className="btn-secondary" aria-expanded={open} onClick={() => setOpen(!open)}>{open ? "Kapat" : "Tarih ver"}</button>}
      </div>
      {moved.size > 0 && (
        <ul className="mt-2 space-y-0.5 text-sm">
          {[...moved].map(([id, n]) => (
            <li key={id}>
              <Link href={`${hrefBase}/${id}`} className="font-medium text-brand-600 hover:underline">{dayLabel(n.due)} kontrolü</Link>
              <span className="text-lead"> · {n.names.join(", ")}</span>
            </li>
          ))}
        </ul>
      )}
      {open && left.length > 0 && (
        <div className="mt-3 space-y-3 border-t border-rule pt-3">
          <fieldset>
            <legend className="label">Yeni teslim tarihi</legend>
            <div className="flex flex-wrap items-center gap-2">
              {[{ n: 1, label: "Haftaya" }, { n: 2, label: "2 hafta sonra" }, { n: 0, label: "Tarih seç" }].map((o) => (
                <button key={o.n} type="button" aria-pressed={weeks === o.n} className={choice(weeks === o.n)} onClick={() => setWeeks(o.n)}>{o.label}</button>
              ))}
              {weeks === 0
                ? <input type="date" aria-label="Yeni teslim tarihi" className="input w-auto" min={addDays(dueDate, 1)} value={custom} onChange={(e) => setCustom(e.target.value)} />
                : <span className="text-sm text-lead">{dayLabel(due)}</span>}
            </div>
          </fieldset>
          {students.length > 1 && (
            <fieldset>
              <legend className="label">Devam edecekler ({picked.length})</legend>
              <ul className="grid max-h-56 gap-x-4 overflow-y-auto rounded-lg px-3 py-1.5 ring-1 ring-rule sm:grid-cols-2 lg:grid-cols-3">
                {left.map((s) => (
                  <li key={s.id}>
                    <label className="flex items-center gap-2 py-1.5 text-sm">
                      <input type="checkbox" checked={picked.includes(s.id)} onChange={(e) => setTouched(e.target.checked ? [...picked, s.id] : picked.filter((id) => id !== s.id))} />
                      <span className="min-w-0 truncate">{s.name}{s.finished && <span className="text-xs text-lead"> · bitirdi</span>}</span>
                    </label>
                  </li>
                ))}
              </ul>
            </fieldset>
          )}
          <div>
            <label className="label" htmlFor="devam-maddeler">Yeni maddeler (isteğe bağlı)</label>
            <textarea id="devam-maddeler" className="input" rows={2} value={text} onChange={(e) => setText(e.target.value)} placeholder="Her satıra bir madde" />
          </div>
          {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
          <button className="btn-primary" disabled={busy || !due || !picked.length} onClick={submit}>{busy ? "Kaydediliyor…" : "Devam ettir"}</button>
        </div>
      )}
    </section>
  );
}
