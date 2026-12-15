"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import QuestionView from "@/modules/question-bank/ui/QuestionView";
import { isOptical, opticalLetter } from "@/modules/question-bank";
import Drawer from "@/shared/ui/Drawer";
import { send } from "@/shared/ui/request";
import type { PeriodDraftData } from "../internal/period-exam-drafts";
import type { periodExamCandidates, periodExamRoster, previewPeriodExam } from "../internal/period-exams";
import PeriodExamPreview from "./PeriodExamPreview";

type Roster = Awaited<ReturnType<typeof periodExamRoster>>;
type Preview = Awaited<ReturnType<typeof previewPeriodExam>>;
type Pool = Awaited<ReturnType<typeof periodExamCandidates>>;
type Candidate = Pool["items"][number];
type CourseSet = { subjectId: string; items: Candidate[] };
type Usage = "" | "used" | "unused";
export type BuilderDraft = { id: string; revision: number; data: PeriodDraftData; questions: Candidate[] };

const MAX_PER_COURSE = 120;
const image = (item: Candidate) => item.hasImage ? `/api/org/question-bank/questions/${item.id}/image` : null;
const snippet = (item: Candidate) => item.content?.stem?.replace(/\s+/g, " ").slice(0, 90) || (item.hasImage ? "Görselli soru" : item.topic || "Soru");
const fmtDay = (iso: string) => new Date(iso).toLocaleDateString("tr-TR", { timeZone: "Europe/Istanbul" });
const ids = (sets: CourseSet[]) => sets.map(({ subjectId, items }) => ({ subjectId, items: items.map((q) => q.id) }));

/** Optik dönem denemesine girmeyen sorunun nedeni (kartta "Seç" yerine yazılır); uygunsa null. */
function unsuitable(item: Candidate, choices: 4 | 5) {
  if (!isOptical(item.type)) return "Optikle okunmayan soru türü";
  const key = opticalLetter(item.type, item.answer);
  if (!key) return "Cevabı girilmemiş";
  if (choices === 4 && (key === "E" || (item.content?.options?.length ?? 0) > 4)) return "Bu soru 5 şıklı, deneme 4 şıklı";
  return null;
}

/**
 * Dönem derslerinden deneme hazırlama: 1) bilgiler ve katılımcılar, 2) ders → havuz → basım sırası çalışma alanı,
 * 3) kitapçık önizlemesi ve oluşturma. Hazırlık taslak olarak kaydedilir (sürümlü; başka sekmedeki eski kayıt ezilmez).
 */
export default function PeriodExamBuilder({ students, subjects, institutionId, academicYearId, term, date: today, outcomes, initialStudentIds, draft, periodLabel }: Roster & {
  institutionId: string;
  academicYearId: string;
  term: number;
  date: string;
  outcomes: { id: string; subjectId: string | null; topic: string }[];
  initialStudentIds?: string[];
  draft?: BuilderDraft | null;
  periodLabel: string;
}) {
  const router = useRouter();
  // Taslaktan açılış: dönemde bulunmayan öğrenci ve dersler ayıklanır, dersin soruları "kapsam dışı" olarak saklanır.
  const [initial] = useState(() => {
    const byId = new Map((draft?.questions ?? []).map((q) => [q.id, q]));
    const offered = new Set(subjects.map((s) => s.id));
    const enrolled = new Set(students.map((s) => s.id));
    const toSet = ({ subjectId, items }: { subjectId: string; items: string[] }) => ({ subjectId, items: items.flatMap((id) => byId.get(id) ?? []) });
    const data = draft?.data;
    const sets = (data?.sets ?? []).map(toSet);
    const lostQuestions = (data ? [...data.sets, ...data.excluded] : []).reduce((n, set) => n + set.items.filter((id) => !byId.has(id)).length, 0);
    const studentIds = data ? data.studentIds.filter((id) => enrolled.has(id)) : initialStudentIds ?? students.map((s) => s.id);
    const absentCourses = sets.filter((set) => !offered.has(set.subjectId)).length;
    const notices = [
      data && data.studentIds.length > studentIds.length && `${data.studentIds.length - studentIds.length} öğrenci bu kayıt döneminde yok, seçimden çıkarıldı.`,
      absentCourses > 0 && `${absentCourses} ders bu dönemde yok. Soruları taslakta saklanır.`,
      lostQuestions > 0 && `${lostQuestions} soru havuzda artık bulunmuyor, seçimden çıkarıldı.`,
    ].filter((x): x is string => !!x);
    const inScope = sets.filter((set) => offered.has(set.subjectId));
    return {
      name: data?.name ?? "", date: data?.date ?? today, choices: (data?.choices ?? 4) as 4 | 5, studentIds, notices, sets: inScope,
      excluded: [...sets.filter((set) => !offered.has(set.subjectId)), ...(data?.excluded ?? []).map(toSet)],
      active: inScope.some((set) => set.subjectId === data?.active) ? data?.active ?? "" : inScope[0]?.subjectId ?? "",
      outcome: data?.outcome ?? "", search: data?.search ?? "", usage: (data?.usage ?? "") as Usage,
      pickStudents: !!initialStudentIds || (!!data && studentIds.length !== students.length),
    };
  });

  const [name, setName] = useState(initial.name);
  const [date, setDate] = useState(initial.date);
  const [choices, setChoices] = useState<4 | 5>(initial.choices);
  const [studentIds, setStudentIds] = useState(initial.studentIds);
  const [pickStudents, setPickStudents] = useState(initial.pickStudents);
  const [studentQuery, setStudentQuery] = useState("");
  const [sets, setSets] = useState<CourseSet[]>(initial.sets);
  const [excluded, setExcluded] = useState<CourseSet[]>(initial.excluded);
  const [active, setActive] = useState(initial.active);
  const [courseQuery, setCourseQuery] = useState("");
  const [outcome, setOutcome] = useState(initial.outcome);
  const [searchInput, setSearchInput] = useState(initial.search);
  const [search, setSearch] = useState(initial.search);
  const [usage, setUsage] = useState<Usage>(initial.usage);
  const [page, setPage] = useState(1);
  const [pool, setPool] = useState<Pool | null>(null);
  const [poolError, setPoolError] = useState("");
  const [pane, setPane] = useState<"pool" | "order">("pool");
  const [zoom, setZoom] = useState<Candidate | null>(null);
  const [undo, setUndo] = useState<{ subjectId: string; item: Candidate; index: number } | null>(null);
  const [preview, setPreview] = useState<Preview | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [draftRef, setDraftRef] = useState(draft ? { id: draft.id, revision: draft.revision } : null);
  const [dirty, setDirty] = useState(false);
  const [savedNote, setSavedNote] = useState(draft ? "Taslak açıldı" : "");

  const selectedStudents = useMemo(() => new Set(studentIds), [studentIds]);
  const enrolledCount = useMemo(() => {
    const counts = new Map<string, number>();
    for (const s of students) if (selectedStudents.has(s.id)) for (const id of s.subjectIds) counts.set(id, (counts.get(id) ?? 0) + 1);
    return counts;
  }, [students, selectedStudents]);
  const activeSet = sets.find((set) => set.subjectId === active);
  const selected = activeSet?.items ?? [];
  const activeSubject = subjects.find((s) => s.id === active);
  const activeOutcomes = outcomes.filter((row) => row.subjectId === active);
  const total = sets.reduce((sum, set) => sum + set.items.length, 0);
  const misfits = sets.reduce((n, set) => n + set.items.filter((item) => unsuitable(item, choices)).length, 0);
  const courseName = (id: string) => subjects.find((s) => s.id === id)?.name ?? "Ders";
  const courseNeedle = courseQuery.trim().toLocaleLowerCase("tr");
  const courses = subjects.filter((s) => (enrolledCount.has(s.id) || sets.some((set) => set.subjectId === s.id))
    && (!courseNeedle || `${s.code} ${s.name}`.toLocaleLowerCase("tr").includes(courseNeedle)));
  const studentNeedle = studentQuery.trim().toLocaleLowerCase("tr");
  const listedStudents = students.filter((s) => !studentNeedle || `${s.name} ${s.studentNo}`.toLocaleLowerCase("tr").includes(studentNeedle));

  useEffect(() => {
    if (!active) return;
    let current = true;
    const params = new URLSearchParams({ subject: active, page: String(page), ...(outcome ? { outcome } : {}), ...(search ? { q: search } : {}), ...(usage ? { usage } : {}) });
    void send<Pool>(`/api/org/exams/personalized/candidates?${params}`, "GET").then((result) => {
      if (!current) return;
      if (result.ok) setPool(result.data);
      else setPoolError(result.error);
    });
    return () => { current = false; };
  }, [active, outcome, search, usage, page]);

  useEffect(() => {
    if (!dirty) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  function changed() {
    setPreview(null);
    setError("");
    setDirty(true);
  }

  function resetPool() {
    setPage(1);
    setPool(null);
    setPoolError("");
  }

  /** Havuz süzgeci taslağa kaydedilir; önizlemeyi geçersiz kılmaz. */
  function filterChanged() {
    resetPool();
    setDirty(true);
  }

  function showCourse(id: string) {
    setPane("pool");
    if (active === id) return;
    setActive(id);
    setOutcome("");
    resetPool();
  }

  function toggleCourse(id: string) {
    const inScope = sets.find((set) => set.subjectId === id);
    if (inScope) {
      // Kapsamdan çıkan dersin seçimi silinmez; ders yeniden eklenince geri gelir.
      const rest = sets.filter((set) => set !== inScope);
      setSets(rest);
      setExcluded([...excluded.filter((set) => set.subjectId !== id), inScope]);
      if (active === id) {
        setActive(rest[0]?.subjectId ?? "");
        resetPool();
      }
    } else {
      const kept = excluded.find((set) => set.subjectId === id);
      setSets([...sets, kept ?? { subjectId: id, items: [] }]);
      setExcluded(excluded.filter((set) => set.subjectId !== id));
      showCourse(id);
    }
    changed();
  }

  function updateQuestions(subjectId: string, items: Candidate[]) {
    setSets((old) => old.map((set) => set.subjectId === subjectId ? { ...set, items } : set));
    changed();
  }

  function move(index: number, by: -1 | 1) {
    const next = [...selected];
    [next[index + by], next[index]] = [next[index], next[index + by]];
    updateQuestions(active, next);
  }

  function remove(item: Candidate) {
    setUndo({ subjectId: active, item, index: selected.findIndex((q) => q.id === item.id) });
    updateQuestions(active, selected.filter((q) => q.id !== item.id));
  }

  function restore() {
    if (!undo) return;
    const set = sets.find((s) => s.subjectId === undo.subjectId);
    if (set && !set.items.some((q) => q.id === undo.item.id)) {
      const items = [...set.items];
      items.splice(Math.min(undo.index, items.length), 0, undo.item);
      updateQuestions(undo.subjectId, items);
    }
    setUndo(null);
  }

  function setStudents(next: string[]) {
    setStudentIds(next);
    changed();
  }

  const examInput = () => ({ institutionId, name, date, choices, studentIds, academicYearId, term, sets: ids(sets) });

  async function saveDraft(): Promise<string | null> {
    setBusy(true);
    setError("");
    const result = await send<{ id: string; revision: number }>("/api/org/exams/personalized/drafts", "POST", {
      institutionId, draft: draftRef ?? undefined,
      data: { name, date, choices, studentIds, academicYearId, term, sets: ids(sets), excluded: ids(excluded), active, outcome, search, usage },
    });
    setBusy(false);
    if (!result.ok) {
      setError(result.status === 409 && draftRef ? `${result.error} Bu sekmedeki değişiklikler kaydedilmedi.` : result.error);
      return null;
    }
    setDraftRef({ id: result.data.id, revision: result.data.revision });
    setDirty(false);
    setSavedNote(`Taslak kaydedildi · ${new Date().toLocaleTimeString("tr-TR", { hour: "2-digit", minute: "2-digit" })}`);
    if (!draftRef) window.history.replaceState(null, "", `/kurum/denemeler/kisisel?draft=${encodeURIComponent(result.data.id)}`);
    return result.data.id;
  }

  async function addToBank() {
    const id = await saveDraft();
    if (!id || !activeSubject) return;
    const back = `/kurum/denemeler/kisisel?draft=${encodeURIComponent(id)}`;
    router.push(`/kurum/soru-havuzu/yaz?${new URLSearchParams({ subject: activeSubject.name, return: back })}`);
  }

  async function runPreview() {
    setBusy(true);
    setError("");
    const result = await send<Preview>("/api/org/exams/personalized", "POST", examInput());
    setBusy(false);
    if (!result.ok) {
      setPreview(null);
      return setError(result.error);
    }
    setPreview(result.data);
    requestAnimationFrame(() => document.getElementById("period-preview")?.scrollIntoView({ behavior: "smooth", block: "start" }));
  }

  async function create() {
    if (!preview?.approval) return;
    setBusy(true);
    setError("");
    const result = await send<{ id: string }>("/api/org/exams/personalized", "POST", {
      ...examInput(), approval: preview.approval, requestId: preview.requestId, draft: draftRef ?? undefined,
    });
    if (result.ok) {
      setDirty(false);
      router.push(`/kurum/denemeler/${result.data.id}`);
      return;
    }
    setBusy(false);
    setError(result.error);
    if (result.status === 409) setPreview(null);
  }

  return (
    <div className="space-y-4">
      {initial.notices.map((notice) => <p key={notice} role="status" className="rounded-md bg-amber-50 px-3 py-2 text-sm text-amber-900">{notice}</p>)}

      <fieldset disabled={busy} className="card space-y-3 p-4">
        <legend className="sr-only">Deneme bilgileri ve katılımcılar</legend>
        <h2 className="font-semibold">1. Deneme ve katılımcılar <span className="font-normal text-lead">· {periodLabel}</span></h2>
        <div className="flex flex-wrap gap-3">
          <label className="grid min-w-56 flex-1 gap-1 text-sm">Deneme adı
            <input required maxLength={120} className="input" value={name} onChange={(e) => { setName(e.target.value); changed(); }} />
          </label>
          <label className="grid gap-1 text-sm">Tarih
            <input required type="date" className="input" value={date} onChange={(e) => { setDate(e.target.value); changed(); }} />
          </label>
          <label className="grid gap-1 text-sm">Şık sayısı
            <select className="input" value={choices} onChange={(e) => { setChoices(e.target.value === "5" ? 5 : 4); changed(); }}>
              <option value="4">4 (A–D)</option><option value="5">5 (A–E)</option>
            </select>
          </label>
        </div>
        <div className="space-y-2 border-t border-rule pt-3 text-sm">
          <div className="flex flex-wrap items-center gap-4" role="radiogroup" aria-label="Katılımcı kapsamı">
            <label className="flex items-center gap-2"><input type="radio" name="period-scope" checked={!pickStudents} onChange={() => { setPickStudents(false); setStudents(students.map((s) => s.id)); }} />
              Dönemin tüm öğrencileri · {students.length}</label>
            <label className="flex items-center gap-2"><input type="radio" name="period-scope" checked={pickStudents} onChange={() => setPickStudents(true)} />
              Öğrenci seç{pickStudents && ` · ${studentIds.length}/${students.length}`}</label>
          </div>
          {pickStudents && <div className="space-y-2">
            <div className="flex flex-wrap gap-2">
              <input className="input w-64" value={studentQuery} onChange={(e) => setStudentQuery(e.target.value)} placeholder="Ad veya numara ara" aria-label="Öğrenci ara" />
              <button type="button" className="btn-secondary" onClick={() => setStudents([...new Set([...studentIds, ...listedStudents.map((s) => s.id)])])}>
                {studentNeedle ? "Bulunanları seç" : "Tümünü seç"}</button>
              <button type="button" className="btn-secondary" onClick={() => setStudents(studentNeedle ? studentIds.filter((id) => !listedStudents.some((s) => s.id === id)) : [])}>
                {studentNeedle ? "Bulunanları bırak" : "Seçimi temizle"}</button>
            </div>
            <div className="grid max-h-56 gap-1 overflow-auto sm:grid-cols-2 lg:grid-cols-3">
              {listedStudents.map((s) => <label className="flex gap-2" key={s.id}>
                <input type="checkbox" checked={selectedStudents.has(s.id)} onChange={(e) => setStudents(e.target.checked ? [...studentIds, s.id] : studentIds.filter((id) => id !== s.id))} />
                <span>{s.name} · {s.studentNo} <span className="text-lead">· {s.subjectIds.length} ders</span></span>
              </label>)}
              {!listedStudents.length && <p className="text-lead">Aramaya uyan öğrenci yok.</p>}
            </div>
          </div>}
        </div>
      </fieldset>

      <section className="card" aria-labelledby="period-workspace">
        <h2 id="period-workspace" className="scroll-mt-4 border-b border-rule px-4 py-3 font-semibold">2. Dersler ve sorular</h2>
        {misfits > 0 && <p role="alert" className="flex flex-wrap items-center gap-2 border-b border-rule bg-amber-50 px-4 py-2 text-sm text-amber-900">
          {misfits} seçili soru {choices} şıklı denemeye uygun değil.
          <button type="button" className="underline underline-offset-2" onClick={() => {
            setSets(sets.map((set) => ({ ...set, items: set.items.filter((item) => !unsuitable(item, choices)) })));
            changed();
          }}>Uygun olmayanları çıkar</button>
        </p>}
        <div className="grid lg:grid-cols-[15rem_minmax(0,1fr)_18rem]">
          <nav className="border-b border-rule p-3 lg:border-r lg:border-b-0" aria-label="Dersler">
            <input className="input mb-2 w-full" value={courseQuery} onChange={(e) => setCourseQuery(e.target.value)} placeholder="Ders kodu veya adı" aria-label="Ders ara" />
            {!courses.length && <p className="text-sm text-lead">{studentIds.length ? "Aramaya uyan ders yok." : "Önce öğrenci seçin."}</p>}
            <ul className="max-h-64 space-y-1 overflow-auto lg:max-h-[38rem]">
              {courses.map((s) => {
                const set = sets.find((x) => x.subjectId === s.id);
                return <li key={s.id} className={`flex items-start gap-2 rounded px-2 py-1.5 text-sm ${active === s.id ? "bg-paper ring-1 ring-rule" : ""}`}>
                  <input type="checkbox" className="mt-1" checked={!!set} disabled={busy} onChange={() => toggleCourse(s.id)}
                    aria-label={`${s.name} ${set ? "kapsamdan çıkar" : "kapsama al"}`} />
                  <button type="button" className="min-w-0 flex-1 text-left" onClick={() => set ? showCourse(s.id) : toggleCourse(s.id)} aria-current={active === s.id ? "true" : undefined}>
                    <span className="block font-medium">{s.code} · {s.name}</span>
                    <span className={`block text-xs ${set && !set.items.length ? "text-amber-800" : "text-lead"}`}>
                      {enrolledCount.get(s.id) ?? 0} öğr. · {set ? (set.items.length ? `${set.items.length} soru` : "Soru seti eksik") : "Kapsam dışı"}
                    </span>
                  </button>
                </li>;
              })}
            </ul>
          </nav>

          {!activeSet ? <p className="p-4 text-sm text-lead lg:col-span-2">Soru seçmek için soldan bir ders işaretleyin. Her ders için bir soru seti hazırlanır, öğrenci yalnızca kayıtlı olduğu derslerin sorularını alır.</p> : <>
            <div className="flex gap-1 border-b border-rule px-3 py-2 lg:hidden" role="tablist" aria-label="Görünüm">
              {([["pool", "Havuz"], ["order", `Seçilenler (${selected.length})`]] as const).map(([key, label]) =>
                <button key={key} type="button" role="tab" aria-selected={pane === key} onClick={() => setPane(key)}
                  className={pane === key ? "btn-primary px-3 py-1.5 text-xs" : "btn-secondary px-3 py-1.5 text-xs"}>{label}</button>)}
            </div>
            <div className={`min-w-0 space-y-3 p-3 ${pane === "pool" ? "" : "hidden lg:block"}`}>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="font-semibold">Soru havuzu · {activeSubject?.code} {activeSubject?.name}</h3>
                <button type="button" className="btn-secondary" disabled={busy} onClick={() => void addToBank()} title="Taslak kaydedilir, yazdığınız soruyla buraya dönersiniz">Havuza soru ekle</button>
              </div>
              <form className="flex flex-wrap items-end gap-2" role="search" onSubmit={(e) => { e.preventDefault(); setSearch(searchInput.trim()); filterChanged(); }}>
                <label className="grid min-w-44 flex-1 gap-1 text-sm">Ara
                  <input className="input" value={searchInput} onChange={(e) => setSearchInput(e.target.value)} placeholder="Metin, konu, kaynak veya soru kimliği" maxLength={120} />
                </label>
                <label className="grid gap-1 text-sm">Konu / kazanım
                  <select className="input max-w-56" value={outcome} onChange={(e) => { setOutcome(e.target.value); filterChanged(); }}>
                    <option value="">Tümü</option>
                    {activeOutcomes.map((row) => <option value={row.id} key={row.id}>{row.topic}</option>)}
                  </select>
                </label>
                <label className="grid gap-1 text-sm">Kullanım
                  <select className="input" value={usage} onChange={(e) => { setUsage(e.target.value as Usage); filterChanged(); }}>
                    <option value="">Tümü</option><option value="unused">Hiç kullanılmamış</option><option value="used">Daha önce kullanılmış</option>
                  </select>
                </label>
                <button className="btn-secondary">Ara</button>
                {(search || outcome || usage) && <button type="button" className="text-sm text-lead underline" onClick={() => {
                  setSearch(""); setSearchInput(""); setOutcome(""); setUsage(""); filterChanged();
                }}>Süzgeci temizle</button>}
              </form>
              {poolError && <p role="alert" className="text-sm text-red-700">{poolError}</p>}
              {!poolError && !pool && <p className="text-sm text-lead">Sorular yükleniyor…</p>}
              {pool && <>
                {pool.items.length ? <ul className="grid gap-2 xl:grid-cols-2">
                  {pool.items.map((item) => {
                    const reason = unsuitable(item, choices);
                    const order = selected.findIndex((q) => q.id === item.id);
                    const key = opticalLetter(item.type, item.answer);
                    return <li key={item.id} className={`flex flex-col rounded border p-2 ${order >= 0 ? "border-brand-600 ring-1 ring-brand-600" : "border-rule"}`}>
                      <div className="paper rounded bg-white p-1 text-black">
                        {item.content || image(item) ? <QuestionView type={item.type} content={item.content ?? { stem: "" }} imageSrc={image(item)} answer={item.answer} optical card />
                          : <p className="text-sm">İçerik bulunamadı.</p>}
                      </div>
                      <div className="mt-2 space-y-0.5 text-xs text-lead">
                        <p>{[item.topic, key && `Cevap ${key}`, item.sourceNote].filter(Boolean).join(" · ")}</p>
                        <p>{item.lastUse ? `${item.uses} kez kullanıldı · Son: ${item.lastUse.name}, ${fmtDay(item.lastUse.date)}` : "Daha önce kullanılmadı"}</p>
                      </div>
                      <div className="mt-auto flex flex-wrap items-center justify-between gap-2 pt-2 text-sm">
                        <span className={order >= 0 ? "font-medium text-brand-700" : reason ? "text-amber-800" : "text-lead"}>
                          {order >= 0 ? `Seçildi · ${order + 1}. sıra` : reason ?? ""}
                        </span>
                        <span className="flex gap-1">
                          <button type="button" className="btn-secondary px-2.5 py-1 text-xs" onClick={() => setZoom(item)}>Büyüt</button>
                          {order >= 0 ? <button type="button" className="btn-secondary px-2.5 py-1 text-xs" onClick={() => remove(item)}>Çıkar</button>
                            : !reason && <button type="button" className="btn-primary px-2.5 py-1 text-xs" disabled={selected.length >= MAX_PER_COURSE}
                              onClick={() => updateQuestions(active, [...selected, item])}>Seç</button>}
                        </span>
                      </div>
                    </li>;
                  })}
                </ul> : <p className="text-sm text-lead">{search || outcome || usage ? "Bu süzgece uyan onaylı soru yok." : "Bu derste onaylı soru yok. “Havuza soru ekle” ile yazabilirsiniz."}</p>}
                {(page > 1 || pool.more) && <div className="flex items-center gap-2">
                  <button type="button" className="btn-secondary" disabled={page <= 1} onClick={() => { setPool(null); setPage(page - 1); }}>Önceki</button>
                  <span className="text-sm">{page}. sayfa</span>
                  <button type="button" className="btn-secondary" disabled={!pool.more} onClick={() => { setPool(null); setPage(page + 1); }}>Sonraki</button>
                </div>}
              </>}
            </div>

            <aside className={`border-t border-rule p-3 lg:border-t-0 lg:border-l ${pane === "order" ? "" : "hidden lg:block"}`} aria-labelledby="print-order">
              <h3 id="print-order" className="font-semibold">Basım sırası · {selected.length}</h3>
              <p className="mb-2 text-xs text-lead">{activeSubject?.name} · {enrolledCount.get(active) ?? 0} öğrenci bu soruları alır</p>
              {undo && undo.subjectId === active && <p role="status" className="mb-2 flex items-center justify-between gap-2 rounded bg-paper px-2 py-1.5 text-xs">
                <span className="min-w-0 truncate">Çıkarıldı: {snippet(undo.item)}</span>
                <button type="button" className="shrink-0 font-medium underline" onClick={restore}>Geri al</button>
              </p>}
              {!selected.length ? <p className="text-sm text-lead">Havuzdan “Seç” ile soru ekleyin.</p> :
                <ol className="max-h-[32rem] divide-y divide-rule overflow-auto text-sm">
                  {selected.map((item, index) => <li key={item.id} className="flex items-center gap-2 py-1.5">
                    <span className="w-6 shrink-0 text-right tabular-nums text-lead">{index + 1}</span>
                    <button type="button" className="min-w-0 flex-1 truncate text-left hover:underline" onClick={() => setZoom(item)} title="Büyüt">{snippet(item)}</button>
                    <span className="flex shrink-0 gap-0.5">
                      <button type="button" className="btn-secondary px-1.5 py-0.5 text-xs" aria-label={`${index + 1}. soruyu yukarı taşı`} disabled={index === 0} onClick={() => move(index, -1)}>↑</button>
                      <button type="button" className="btn-secondary px-1.5 py-0.5 text-xs" aria-label={`${index + 1}. soruyu aşağı taşı`} disabled={index === selected.length - 1} onClick={() => move(index, 1)}>↓</button>
                      <button type="button" className="btn-secondary px-1.5 py-0.5 text-xs" aria-label={`${index + 1}. soruyu çıkar`} onClick={() => remove(item)}>Çıkar</button>
                    </span>
                  </li>)}
                </ol>}
              {sets.length > 1 && <div className="mt-3 border-t border-rule pt-2 text-xs">
                <h4 className="mb-1 font-medium">Tüm dersler</h4>
                <ul className="space-y-0.5">
                  {sets.map((set) => <li key={set.subjectId}>
                    <button type="button" className={`w-full text-left hover:underline ${set.items.length ? "text-lead" : "text-amber-800"}`} onClick={() => showCourse(set.subjectId)}>
                      {courseName(set.subjectId)} · {set.items.length ? `${set.items.length} soru` : "Soru seti eksik"}
                    </button>
                  </li>)}
                </ul>
              </div>}
            </aside>
          </>}
        </div>
      </section>

      {preview && <PeriodExamPreview preview={preview} busy={busy} onCreate={() => void create()}
        courseCounts={sets.map((set) => ({ id: set.subjectId, name: courseName(set.subjectId), count: set.items.length }))}
        onOpenCourse={(id) => { showCourse(id); document.getElementById("period-workspace")?.scrollIntoView({ behavior: "smooth" }); }} />}

      <div className="sticky bottom-0 z-20 flex flex-wrap items-center gap-x-4 gap-y-2 rounded-t-md border-t border-rule bg-surface/95 px-3 py-2.5 backdrop-blur">
        <span className="text-sm"><b>{total} soru seçildi</b> <span className="text-lead">· {sets.length} ders · {studentIds.length} öğrenci</span></span>
        <span className="text-xs text-lead" role="status">{dirty ? "Kaydedilmemiş değişiklik var" : savedNote}</span>
        {error && <span role="alert" className="text-sm font-medium text-red-700">{error}</span>}
        <span className="ml-auto flex gap-2">
          <button type="button" className="btn-secondary" disabled={busy} onClick={() => void saveDraft()}>Taslağı kaydet</button>
          <button type="button" className="btn-primary" disabled={busy || !studentIds.length || !sets.length} onClick={() => void runPreview()}>Kitapçıkları önizle</button>
        </span>
      </div>

      <Drawer open={!!zoom} title="Soru" size="wide" onClose={() => setZoom(null)} initialFocus="close">
        {zoom && <div className="space-y-3">
          <div className="paper rounded bg-white p-3 text-black ring-1 ring-rule">
            <QuestionView type={zoom.type} content={zoom.content ?? { stem: "" }} imageSrc={image(zoom)} answer={zoom.answer} optical detailZoom={100} />
          </div>
          <p className="text-sm text-lead">{[zoom.topic, zoom.sourceNote, `Soru kimliği ${zoom.id}`].filter(Boolean).join(" · ")}</p>
        </div>}
      </Drawer>
    </div>
  );
}
