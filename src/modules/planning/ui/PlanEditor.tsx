"use client";
import { Fragment, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowDown, ArrowUp, Minus, Plus, X } from "lucide-react";
import { send } from "@/shared/ui/request";
import { schoolYearRange } from "../calendar";
import { editPlan, formatPlan, mondayOf, parsePlan, PLAN_HELP, planRows, type PlanEdit, type Range } from "../plan";
import { addDays, fmtDay, ymd } from "@/shared/date";
import { sameSubject } from "@/modules/catalog";
import { gradeLabel, topicKey } from "@/modules/curriculum";

type Holiday = Range & { classroomId: string | null };
type Template = { subject: string; grade: string; levelId: string | null; topics: number; source: string };

type Props = {
  planId?: string;
  year: number;
  range?: { from: string; to: string };
  classrooms: { id: string; name: string; level?: string }[];
  subjectsByClass: Record<string, string[]>;
  /** Sınıfın düzeyine uyan müfredat setlerinden hazır plan metinleri (müfredat ekranından). */
  templatesByClass?: Record<string, Template[]>;
  holidays: Holiday[];
  initial: { classroomId: string; subject: string; startDate: string; source: string; curriculumLevelId?: string | null };
  curriculumLevelName?: string;
};

const fmt = (d: string) => fmtDay(d, { day: "numeric", month: "short" });
const span = (week: string, endWeek: string) => `${fmt(week)} – ${fmt(addDays(endWeek, 4))}`;

const EXAMPLE = "# 1. Ünite\nBirinci konu | 3\nİkinci konu | 2\n+ Aynı hafta işlenecek konu\n# 2. Ünite\nÜçüncü konu | 4";
const icon = "inline-flex size-8 items-center justify-center rounded-md text-lead hover:bg-mist hover:text-graphite disabled:opacity-30 disabled:hover:bg-transparent";

/**
 * Yıllık ders planı oluşturma / düzenleme: hafta çizelgesi. Her satır bir konu, dağıtıldığı ders haftası ve tarihleriyle;
 * süre (− +), sıra (↑ ↓), aynı hafta ve kaldırma düğmeyle değişir, tatil haftaları araya kendiliğinden girer.
 * "Metin" sekmesi aynı planın metin hâlidir (Excel'den yapıştırma, toplu düzeltme); kayıt biçimi metindir.
 * Konular müfredattan gelir; plan müfredat setine bağlanır (birden çok set uyuyorsa doldurulan set).
 */
export default function PlanEditor(p: Props) {
  const router = useRouter();
  const editing = !!p.planId;
  /** Ders sınıfın derslerinden seçilir; düzenlenen planın (eski) dersi listede yoksa o da seçenek olur. */
  const optionsFor = (classroomId: string) => {
    const list = p.subjectsByClass[classroomId] ?? [];
    return editing && p.initial.subject && !list.includes(p.initial.subject) ? [p.initial.subject, ...list] : list;
  };
  const pickSubject = (classroomId: string, wanted: string) => {
    const opts = optionsFor(classroomId);
    return opts.find((s) => s === wanted) ?? opts.find((s) => sameSubject(s, wanted)) ?? opts[0] ?? "";
  };
  const [f, setF] = useState(() => ({
    ...p.initial, subject: pickSubject(p.initial.classroomId, p.initial.subject), curriculumLevelId: p.initial.curriculumLevelId ?? "",
  }));
  const [view, setView] = useState<"weeks" | "text">("weeks");
  const [history, setHistory] = useState<string[]>([]);
  const [adding, setAdding] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const set = (x: Partial<typeof f>) => setF((cur) => ({ ...cur, ...x }));
  const range = p.range ?? schoolYearRange(p.year);
  const thisWeek = mondayOf(ymd());

  const holidays = useMemo(() => p.holidays.filter((h) => !h.classroomId || h.classroomId === f.classroomId), [p.holidays, f.classroomId]);
  const { lines, errors } = useMemo(() => parsePlan(f.source), [f.source]);
  const rows = useMemo(() => (f.startDate ? planRows(lines, f.startDate, holidays) : []), [lines, f.startDate, holidays]);
  const topicRows = rows.flatMap((r) => (r.kind === "topic" ? [r] : []));
  const last = topicRows.reduce<string | null>((a, r) => (a === null || r.endWeek > a ? r.endWeek : a), null);
  const teachingWeeks = topicRows.reduce((a, r) => Math.max(a, r.to), 0);
  const overflow = last !== null && addDays(last, 4) > range.to;

  const subjects = optionsFor(f.classroomId);
  const allTemplates = p.templatesByClass?.[f.classroomId] ?? [];
  const templates = f.subject.trim() ? allTemplates.filter((t) => sameSubject(t.subject, f.subject)) : allTemplates;
  // Bağlı müfredat: doldurulan set; seçilmemişse sunucunun kendiliğinden bağladığı (sınıfın düzeyiyle aynı, yoksa ilk uyan)
  const level = p.classrooms.find((c) => c.id === f.classroomId)?.level ?? "";
  const linked = f.curriculumLevelId
    ? templates.find((t) => t.levelId === f.curriculumLevelId)
    : level ? (templates.find((t) => t.grade === level) ?? templates[0]) : undefined;
  const linkedName = linked ? `${linked.subject} · ${gradeLabel(linked.grade)}` : f.curriculumLevelId ? gradeLabel(p.curriculumLevelName ?? "Kayıtlı set") : "";
  const curriculum = useMemo(() => (linked ? parsePlan(linked.source).lines : []), [linked]);
  const known = useMemo(() => new Set(curriculum.map((l) => topicKey(l.topic))), [curriculum]);
  const inPlan = new Set(lines.map((l) => topicKey(l.topic)));
  const missing = curriculum.filter((l) => !inPlan.has(topicKey(l.topic)));
  const locked = errors.length > 0;

  function apply(e: PlanEdit) {
    if (locked) return;
    setHistory((h) => [...h.slice(-49), f.source]);
    set({ source: formatPlan(editPlan(lines, e)) });
    // Taşınan konunun düğmesi odakta kalsın (klavyeyle art arda taşıma)
    if (e.kind === "move") {
      const to = e.index + e.delta;
      requestAnimationFrame(() => document.querySelector<HTMLButtonElement>(`[data-plan-row="${to}"] [data-act="${e.delta < 0 ? "up" : "down"}"]`)?.focus());
    }
  }

  function undo() {
    const prev = history[history.length - 1];
    if (prev === undefined) return;
    setHistory((h) => h.slice(0, -1));
    set({ source: prev });
  }

  /** Konu ekler. Müfredatta olup planda olmayan bir konuysa ünitesi ve süresiyle müfredattaki yerine girer. */
  function add() {
    const name = adding.trim();
    if (!name) return;
    const k = curriculum.findIndex((l) => topicKey(l.topic) === topicKey(name) && !inPlan.has(topicKey(l.topic)));
    if (k < 0) {
      apply({ kind: "add", line: { topic: name, unit: lines[lines.length - 1]?.unit ?? "", weeks: 1 } });
    } else {
      const c = curriculum[k];
      // Müfredatta kendinden önce gelen ve planda bulunan en yakın konunun arkasına
      let at = 0;
      for (let j = k - 1; j >= 0; j--) {
        const i = lines.findIndex((l) => topicKey(l.topic) === topicKey(curriculum[j].topic));
        if (i >= 0) { at = i + 1; break; }
      }
      apply({ kind: "add", line: { topic: c.topic, unit: c.unit, weeks: Math.max(1, c.weeks) }, at });
    }
    setAdding("");
  }

  async function save() {
    setBusy(true);
    setError("");
    const r = await send<{ id?: string }>(editing ? `/api/org/plans/${p.planId}` : "/api/org/plans", editing ? "PUT" : "POST", { ...f, year: p.year });
    setBusy(false);
    if (!r.ok) return setError(r.error);
    router.push(`/kurum/takvim/plan/${editing ? p.planId : r.data.id}`);
    router.refresh();
  }

  function applyTemplate(t: Template) {
    if (f.source.trim() && f.source !== t.source && !confirm("Konu listesi müfredattaki konularla değiştirilsin mi?")) return;
    setHistory((h) => [...h.slice(-49), f.source]);
    set({ source: t.source, subject: f.subject.trim() || t.subject, curriculumLevelId: t.levelId ?? "" });
  }

  let unit = "";
  return (
    <div className="space-y-4">
      <div className="card grid grid-cols-1 gap-3 p-4 sm:grid-cols-3">
        <div>
          <label className="label" htmlFor="plan-class">Sınıf</label>
          <select id="plan-class" className="input" value={f.classroomId} disabled={editing} onChange={(e) => set({ classroomId: e.target.value, subject: pickSubject(e.target.value, f.subject), curriculumLevelId: "" })}>
            {p.classrooms.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
        </div>
        <div>
          <label className="label" htmlFor="plan-subject">Ders</label>
          {subjects.length ? (
            <select id="plan-subject" className="input" value={f.subject} disabled={editing} onChange={(e) => set({ subject: e.target.value, curriculumLevelId: "" })}>
              {subjects.map((s) => <option key={s} value={s}>{s}</option>)}
            </select>
          ) : (
            <p className="pt-2 text-sm text-amber-700">
              Bu sınıfın dersi yok.{" "}
              <Link href={`/kurum/dersler?class=${f.classroomId}&new=1`} className="font-medium text-brand-600 hover:underline">Dersler sayfasında ekleyin</Link>.
            </p>
          )}
        </div>
        <div>
          <label className="label" htmlFor="plan-start">İlk hafta</label>
          <input id="plan-start" type="date" className="input" min={range.from} max={range.to} value={f.startDate} onChange={(e) => set({ startDate: e.target.value })} />
        </div>
      </div>

      <div className="card overflow-hidden">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2 border-b border-rule/70 px-4 py-2.5">
          <h3 className="card-title">Konular</h3>
          {linkedName && (
            <span className="text-[13px] text-lead">
              <b className="font-semibold text-graphite">{linkedName}</b> müfredatına bağlı <span className="text-emerald-700">✓</span>
            </span>
          )}
          <div className="ml-auto flex items-center gap-2">
            <div className="inline-flex rounded-lg bg-mist p-0.5 text-[13px]" role="group" aria-label="Görünüm">
              {(["weeks", "text"] as const).map((v) => (
                <button
                  key={v}
                  type="button"
                  aria-pressed={view === v}
                  onClick={() => setView(v)}
                  className={`rounded-md px-3 py-1 ${view === v ? "bg-surface font-medium text-graphite ring-1 ring-rule" : "text-lead hover:text-graphite"}`}
                >
                  {v === "weeks" ? "Haftalar" : "Metin"}
                </button>
              ))}
            </div>
            <button type="button" className="btn-secondary px-2.5 py-1 text-[13px]" disabled={!history.length} onClick={undo}>Geri al</button>
          </div>
        </div>

        {templates.length > 0 ? (
          <div className="flex flex-wrap items-center gap-1.5 border-b border-rule/70 px-4 py-2 text-[13px]">
            <span className="text-lead">Müfredattan doldur:</span>
            {templates.map((t) => (
              <button key={t.subject + t.grade} type="button" className="btn-secondary px-2 py-0.5 text-[13px]" onClick={() => applyTemplate(t)}>
                {t.subject} · {gradeLabel(t.grade)} <span className="font-normal text-lead">({t.topics} konu)</span>
              </button>
            ))}
            {templates.length > 1 && <span className="text-xs text-lead">Plan, doldurduğunuz müfredata bağlanır.</span>}
          </div>
        ) : (
          subjects.length > 0 && (
            <p className="border-b border-rule/70 bg-amber-50 px-4 py-2 text-[13px] text-amber-800">
              Bu ders ve sınıf düzeyi için müfredat yok. Konuları elle yazabilirsiniz ama müfredat takibine girmez.{" "}
              <Link href="/kurum/mufredat?new=1" className="font-medium underline">Müfredat ekle</Link>
            </p>
          )
        )}
        {overflow && (
          <p className="border-b border-rule/70 bg-amber-50 px-4 py-2 text-sm text-amber-800">Plan eğitim yılının sonunu ({fmt(range.to)}) aşıyor; bazı konuları kısaltın.</p>
        )}
        {errors.length > 0 && (
          <div className="border-b border-rule/70 bg-amber-50 px-4 py-2 text-sm text-amber-800">
            <ul>{errors.slice(0, 5).map((e) => <li key={e}>{e}</li>)}</ul>
            {view === "weeks" && (
              <p className="mt-1 text-[13px]">
                Çizelge bu satırlar düzeltilene kadar kilitli.{" "}
                <button type="button" className="font-medium underline" onClick={() => setView("text")}>Metinde düzeltin</button>
              </p>
            )}
          </div>
        )}

        {view === "text" ? (
          <div className="p-4">
            <textarea
              className="input font-mono text-sm"
              rows={18}
              value={f.source}
              onChange={(e) => set({ source: e.target.value })}
              placeholder={EXAMPLE}
              aria-label="Plan metni"
            />
            <p className="mt-1 text-xs text-lead">{PLAN_HELP} Excel&apos;den iki sütun (konu, hafta) kopyalayıp yapıştırabilirsiniz.</p>
          </div>
        ) : rows.length === 0 ? (
          <p className="p-8 text-center text-sm text-lead">
            Henüz konu yok. {templates.length ? "Yukarıdan müfredattan doldurun" : "Aşağıdan konu ekleyin"} ya da &quot;Metin&quot; sekmesinde yazın.
          </p>
        ) : (
          <div role="list" aria-label="Ders haftaları" className="divide-y divide-rule/70">
            {rows.map((r) => {
              if (r.kind === "holiday") {
                return (
                  <div key={`h-${r.week}`} role="listitem" className="flex items-center gap-x-3 bg-red-50/60 px-4 py-1.5 text-sm text-red-700">
                    <span className="w-12 shrink-0" />
                    <span className="num w-36 shrink-0 whitespace-nowrap">{span(r.week, r.week)}</span>
                    <span>Tatil haftası</span>
                  </div>
                );
              }
              const { index, line } = r;
              const head = line.unit && line.unit !== unit ? line.unit : "";
              unit = line.unit;
              const now = !line.sameWeek && r.week <= thisWeek && thisWeek <= r.endWeek;
              const outside = !!linked && !known.has(topicKey(line.topic));
              return (
                <Fragment key={`t-${index}`}>
                  {head && <div className="bg-paper px-4 py-1 text-[12.5px] font-semibold text-lead">{head}</div>}
                  <div role="listitem" data-plan-row={index} className={`flex flex-wrap items-center gap-x-3 gap-y-0.5 px-4 py-1 text-sm ${now ? "bg-brand-50/50" : ""}`}>
                    <span className="num w-12 shrink-0 text-right text-xs text-lead" title="Ders haftası (tatiller sayılmaz)">
                      {line.sameWeek ? "" : r.from === r.to ? `${r.from}.` : `${r.from}–${r.to}.`}
                    </span>
                    <span className={`num w-36 shrink-0 whitespace-nowrap ${now ? "font-medium text-brand-700" : "text-lead"}`}>
                      {line.sameWeek ? "" : span(r.week, r.endWeek)}
                      {now && <span className="ml-1.5 text-[11.5px]">bu hafta</span>}
                    </span>
                    <span className={`min-w-0 flex-1 basis-56 py-1 ${line.sameWeek ? "border-l-2 border-rule pl-3" : ""}`}>
                      <span className="font-medium">{line.topic}</span>
                      {line.sameWeek && <span className="ml-2 text-xs text-lead">aynı hafta</span>}
                      {outside && (
                        <span className="badge ml-2 bg-amber-50 text-amber-800" title="Bu konu bağlı müfredatta yok; müfredat takibinde sayılmaz.">müfredatta yok</span>
                      )}
                    </span>
                    <span className="ml-auto flex shrink-0 items-center gap-0.5">
                      {!line.sameWeek && (
                        <>
                          <button type="button" className={icon} disabled={locked || line.weeks <= 1} aria-label={`${line.topic}: süreyi kısalt`} onClick={() => apply({ kind: "weeks", index, delta: -1 })}>
                            <Minus aria-hidden="true" size={15} />
                          </button>
                          <span className="num w-11 text-center text-[13px]">{line.weeks} hf</span>
                          <button type="button" className={icon} disabled={locked || line.weeks >= 20} aria-label={`${line.topic}: süreyi uzat`} onClick={() => apply({ kind: "weeks", index, delta: 1 })}>
                            <Plus aria-hidden="true" size={15} />
                          </button>
                        </>
                      )}
                      <span className="mx-1 h-5 w-px bg-rule" aria-hidden="true" />
                      <button type="button" data-act="up" className={icon} disabled={locked || index === 0} aria-label={`${line.topic}: yukarı taşı`} onClick={() => apply({ kind: "move", index, delta: -1 })}>
                        <ArrowUp aria-hidden="true" size={15} />
                      </button>
                      <button type="button" data-act="down" className={icon} disabled={locked || index === lines.length - 1} aria-label={`${line.topic}: aşağı taşı`} onClick={() => apply({ kind: "move", index, delta: 1 })}>
                        <ArrowDown aria-hidden="true" size={15} />
                      </button>
                      <button
                        type="button"
                        aria-pressed={line.sameWeek}
                        disabled={locked || index === 0}
                        title="Önceki konuyla aynı haftada işlensin"
                        onClick={() => apply({ kind: "sameWeek", index })}
                        className="h-8 rounded-md px-2 text-xs whitespace-nowrap text-lead hover:bg-mist hover:text-graphite disabled:opacity-30 disabled:hover:bg-transparent aria-pressed:bg-brand-50 aria-pressed:text-brand-700"
                      >
                        aynı hf
                      </button>
                      <button type="button" className={icon} disabled={locked} aria-label={`${line.topic}: plandan kaldır`} onClick={() => apply({ kind: "remove", index })}>
                        <X aria-hidden="true" size={15} />
                      </button>
                    </span>
                  </div>
                </Fragment>
              );
            })}
          </div>
        )}

        <div className="flex flex-wrap items-center gap-x-4 gap-y-2 border-t border-rule/70 px-4 py-2.5 text-[13px] text-lead">
          <span>
            {lines.length} konu · {teachingWeeks} ders haftası{last && ` · son hafta ${span(last, last)}`}
          </span>
          {view === "weeks" && (
            <form className="ml-auto flex w-full gap-2 sm:w-auto" onSubmit={(e) => { e.preventDefault(); add(); }}>
              <input
                className="input min-w-0 flex-1 py-1 text-sm sm:w-72"
                list="plan-missing-topics"
                placeholder={missing.length ? `Konu ekle (müfredatta ${missing.length} konu planda yok)` : "Konu ekle"}
                value={adding}
                onChange={(e) => setAdding(e.target.value)}
                aria-label="Eklenecek konu"
              />
              <datalist id="plan-missing-topics">
                {missing.map((l, i) => <option key={i} value={l.topic} />)}
              </datalist>
              <button className="btn-secondary py-1" disabled={locked || !adding.trim()}>Ekle</button>
            </form>
          )}
        </div>
      </div>

      {editing && <p className="text-xs text-lead">Kaydedince konular yeniden dağıtılır; aynı adı taşıyan konuların &quot;işlendi&quot; bilgisi korunur.</p>}
      {error && <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>}
      <div className="flex justify-end gap-2">
        <button type="button" className="btn-secondary" onClick={() => router.back()}>Vazgeç</button>
        <button type="button" className="btn-primary" disabled={busy || errors.length > 0 || !lines.length || !f.subject.trim()} onClick={save}>
          {editing ? "Kaydet" : "Planı oluştur"}
        </button>
      </div>
    </div>
  );
}
