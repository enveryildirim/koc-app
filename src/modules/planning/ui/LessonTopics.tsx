"use client";
import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { topicKey } from "@/modules/curriculum";
import { send, type Method } from "@/shared/ui/request";

type Topic = { id: string; topic: string; unit?: string; doneDate: string | null; state: "done" | "late" | "current" | "upcoming" };
type Lesson = { classroomId: string; subject: string; date: string; sessionId: string | null };
type Topics = {
  /** null: dersin yıllık planı yok; yalnız elle konu yazılır */
  planId: string | null;
  items: Topic[];
  /** Kartta görünmeyen işlenmemiş plan konuları ("Başka konu işlendi" araması) */
  others: { id: string; topic: string; unit: string }[];
  /** O gün işlenen plan dışı konular */
  extras: { id: string; topic: string }[];
};

const SUGGESTIONS = 6;

/**
 * Yoklama ekranında: bu derste işlenen konuları yıllık plandan işaretleme. "Başka konu işlendi" ile ilerideki bir plan konusu
 * seçilir ya da planda olmayan konu yazılır (plan dışı).
 * `planLink`: yıllık plan bağlantısı (öğretmen ekranında yok; plan sayfası yönetim panelindedir).
 */
export default function LessonTopics({ topics, lesson, planLink = true }: { topics: Topics; lesson: Lesson; planLink?: boolean }) {
  const { planId, items, others, extras } = topics;
  const router = useRouter();
  const [pending, setPending] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  const [text, setText] = useState("");

  async function save(key: string, url: string, method: Method, body?: unknown) {
    setPending(key);
    const r = await send(url, method, body);
    setPending(null);
    if (!r.ok) {
      alert(r.error);
      return false;
    }
    router.refresh();
    return true;
  }
  const mark = (id: string, done: boolean) => save(id, `/api/org/plans/items/${id}`, "PATCH", { done, date: lesson.date, sessionId: lesson.sessionId });
  const close = () => {
    setAdding(false);
    setText("");
  };

  const key = topicKey(text);
  const open = [...items.filter((t) => !t.doneDate), ...others];
  const found = key ? open.filter((t) => topicKey(t.topic).includes(key)).slice(0, SUGGESTIONS) : [];

  return (
    <div className="card mb-6 p-4">
      <div className="mb-2 flex items-center justify-between">
        <h3 className="card-title">Bu derste işlenen konu</h3>
        {planLink && planId && <Link href={`/kurum/takvim/plan/${planId}`} className="text-sm text-brand-700 hover:underline">Konu takibi</Link>}
      </div>
      {planId && items.length === 0 && <p className="mb-2 text-sm text-lead">Plandaki tüm konular işlendi.</p>}
      {items.length + extras.length > 0 && (
        <div className="mb-2 flex flex-wrap gap-2">
          {items.map((t) => (
            <label
              key={t.id}
              className={`flex cursor-pointer items-center gap-2 rounded-lg px-3 py-1.5 text-sm ring-1 ${
                t.doneDate ? "bg-emerald-50 text-emerald-800 ring-emerald-200" : t.state === "late" ? "ring-red-200" : t.state === "current" ? "ring-brand-300" : "ring-rule"
              }`}
            >
              <input type="checkbox" checked={!!t.doneDate} disabled={pending === t.id} onChange={() => mark(t.id, !t.doneDate)} className="accent-emerald-600" />
              {t.unit && <span className="text-xs text-lead">{t.unit} ·</span>}
              {t.topic}
              {!t.doneDate && t.state === "late" && <span className="text-xs text-red-700">gecikti</span>}
              {!t.doneDate && t.state === "current" && <span className="text-xs text-brand-600">bu hafta</span>}
            </label>
          ))}
          {extras.map((x) => (
            <span key={x.id} className="flex items-center gap-2 rounded-lg bg-emerald-50 px-3 py-1.5 text-sm text-emerald-800 ring-1 ring-emerald-200">
              <span className="min-w-0 break-words">{x.topic}</span>
              {planId && <span className="shrink-0 text-xs text-lead">plan dışı</span>}
              <button
                type="button"
                disabled={pending === x.id}
                onClick={() => save(x.id, `/api/org/plans/extra-topics/${x.id}`, "DELETE")}
                className="-my-1 -mr-1.5 shrink-0 px-1.5 py-1 text-lead hover:text-red-700"
                aria-label={`${x.topic}: kaldır`}
                title="Kaldır"
              >
                ✕
              </button>
            </span>
          ))}
        </div>
      )}

      {!adding ? (
        <button type="button" onClick={() => setAdding(true)} className="text-sm text-brand-700 hover:underline">
          {planId ? "+ Başka konu işlendi" : "+ İşlenen konuyu yaz"}
        </button>
      ) : (
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            if (text.trim() && (await save("new", "/api/org/plans/extra-topics", "POST", { ...lesson, topic: text }))) close();
          }}
        >
          <div className="flex flex-wrap items-center gap-2">
            <input
              className="input min-w-0 flex-1 basis-52"
              value={text}
              onChange={(e) => setText(e.target.value)}
              onKeyDown={(e) => e.key === "Escape" && close()}
              maxLength={200}
              placeholder={planId ? "Konuyu yazın; planda varsa aşağıda çıkar" : "İşlenen konu"}
              aria-label="İşlenen konu"
              autoFocus
            />
            <button type="submit" className="btn-secondary" disabled={!text.trim() || pending !== null}>Ekle</button>
            <button type="button" className="text-sm text-lead hover:text-graphite" onClick={close}>Vazgeç</button>
          </div>
          {found.length > 0 && (
            <div className="mt-2">
              <p className="mb-1 text-xs text-lead">Plandaki konular</p>
              <ul className="divide-y divide-rule/70 rounded-lg text-sm ring-1 ring-rule">
                {found.map((t) => (
                  <li key={t.id}>
                    <button type="button" disabled={pending !== null} onClick={async () => { if (await mark(t.id, true)) close(); }} className="w-full px-3 py-2 text-left hover:bg-paper">
                      {t.unit && <span className="mr-1.5 text-xs text-lead">{t.unit} ·</span>}
                      {t.topic}
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          )}
          {planId && key && !found.length && <p className="mt-1.5 text-xs text-lead">Planda böyle bir konu yok; plan dışı olarak eklenir.</p>}
        </form>
      )}
    </div>
  );
}
