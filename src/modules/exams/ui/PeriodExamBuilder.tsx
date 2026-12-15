"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import QuestionView from "@/modules/question-bank/ui/QuestionView";
import { isOptical, opticalLetter } from "@/modules/question-bank";
import { send } from "@/shared/ui/request";
import type { periodExamCandidates, periodExamRoster, previewPeriodExam } from "../internal/period-exams";

type Roster = Awaited<ReturnType<typeof periodExamRoster>>;
type Preview = Awaited<ReturnType<typeof previewPeriodExam>>;
type Pool = Awaited<ReturnType<typeof periodExamCandidates>>;
type Candidate = Pool["items"][number];

export default function PeriodExamBuilder({ students, subjects, institutionId, academicYearId, term, date: today, outcomes, initialStudentIds }: Roster & {
  institutionId: string;
  academicYearId: string;
  initialStudentIds?: string[];
  term: number;
  date: string;
  outcomes: { id: string; subjectId: string | null; topic: string }[];
}) {
  const router = useRouter();
  const [name, setName] = useState("");
  const [date, setDate] = useState(today);
  const [choices, setChoices] = useState<4 | 5>(4);
  const [studentIds, setStudentIds] = useState(initialStudentIds ?? students.map((s) => s.id));
  const [sets, setSets] = useState<Record<string, Candidate[]>>({});
  const [active, setActive] = useState("");
  const [outcome, setOutcome] = useState("");
  const [page, setPage] = useState(1);
  const [pool, setPool] = useState<Pool | null>(null);
  const [poolError, setPoolError] = useState("");
  const [preview, setPreview] = useState<Preview | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const selected = sets[active] ?? [];
  const selectedIds = new Set(selected.map((q) => q.id));
  const readyCourses = studentIds.length ? new Set(students.filter((s) => studentIds.includes(s.id)).flatMap((s) => s.subjectIds)) : new Set<string>();
  const activeOutcomes = outcomes.filter((row) => row.subjectId === active);

  useEffect(() => {
    if (!active) return;
    let current = true;
    const query = new URLSearchParams({ subject: active, page: String(page), ...(outcome ? { outcome } : {}) });
    void send<Pool>(`/api/org/exams/personalized/candidates?${query}`, "GET").then((result) => {
      if (!current) return;
      if (result.ok) setPool(result.data);
      else setPoolError(result.error);
    });
    return () => { current = false; };
  }, [active, outcome, page]);

  function resetPreview() {
    setPreview(null);
    setError("");
  }

  function showCourse(id: string) {
    if (active === id) return;
    setActive(id);
    setOutcome("");
    setPage(1);
    setPool(null);
    setPoolError("");
  }

  function toggleCourse(id: string) {
    const next = { ...sets };
    const adding = !(id in next);
    if (adding) next[id] = [];
    else delete next[id];
    setSets(next);
    if (adding || id === active) showCourse(adding ? id : Object.keys(next)[0] ?? "");
    resetPreview();
  }

  function updateQuestions(questions: Candidate[]) {
    setSets((old) => ({ ...old, [active]: questions }));
    resetPreview();
  }

  async function submit(save: boolean) {
    if (save && !preview?.approval) return;
    setBusy(true);
    setError("");
    const input = {
      institutionId, name, date, choices, studentIds, academicYearId, term,
      sets: Object.entries(sets).map(([subjectId, questions]) => ({ subjectId, items: questions.map((q) => q.id) })),
    };
    if (save) {
      const result = await send<{ id: string }>("/api/org/exams/personalized", "POST", { ...input, approval: preview?.approval, requestId: preview?.requestId });
      if (result.ok) {
        router.push(`/kurum/denemeler/${result.data.id}`);
        return;
      }
      setError(result.error);
      if (result.status === 409) setPreview(null);
    } else {
      const result = await send<Preview>("/api/org/exams/personalized", "POST", input);
      if (result.ok) {
        setPreview(result.data);
      } else {
        setPreview(null);
        setError(result.error);
      }
    }
    setBusy(false);
  }

  return (
    <form className="max-w-6xl space-y-4" onSubmit={(e) => { e.preventDefault(); void submit(false); }}>
      <fieldset disabled={busy} className="card flex flex-wrap gap-3 p-4">
        <label className="grid flex-1 gap-1 text-sm">Deneme adı
          <input required maxLength={120} className="input" value={name} onChange={(e) => { setName(e.target.value); resetPreview(); }} />
        </label>
        <label className="grid gap-1 text-sm">Tarih
          <input required type="date" className="input" value={date} onChange={(e) => { setDate(e.target.value); resetPreview(); }} />
        </label>
        <label className="grid gap-1 text-sm">Şık sayısı
          <select className="input" value={choices} onChange={(e) => { setChoices(e.target.value === "5" ? 5 : 4); resetPreview(); }}>
            <option value="4">4 (A–D)</option><option value="5">5 (A–E)</option>
          </select>
        </label>
      </fieldset>
      <fieldset disabled={busy} className="card space-y-3 p-4">
        <details>
          <summary className="cursor-pointer font-semibold">Katılımcılar · {studentIds.length}/{students.length}</summary>
          <div className="my-2 flex gap-2">
            <button type="button" className="btn-secondary" onClick={() => { setStudentIds(students.map((s) => s.id)); resetPreview(); }}>Tümünü seç</button>
            <button type="button" className="btn-secondary" onClick={() => { setStudentIds([]); resetPreview(); }}>Seçimi temizle</button>
          </div>
          <div className="grid max-h-56 gap-1 overflow-auto sm:grid-cols-2">
            {students.map((s) => <label className="flex gap-2 text-sm" key={s.id}>
              <input type="checkbox" checked={studentIds.includes(s.id)} onChange={(e) => {
                setStudentIds((old) => e.target.checked ? [...old, s.id] : old.filter((id) => id !== s.id));
                resetPreview();
              }} />{s.name} · {s.studentNo}
            </label>)}
          </div>
        </details>
        <div className="border-t border-rule pt-3">
          <h2 className="font-semibold">Kapsanan dersler</h2>
          <div className="mt-2 grid max-h-64 gap-1 overflow-auto sm:grid-cols-2 lg:grid-cols-3">
            {subjects.filter((s) => readyCourses.has(s.id) || s.id in sets).map((s) => <label key={s.id} className="flex items-center gap-2 text-sm">
              <input type="checkbox" checked={s.id in sets} onChange={() => toggleCourse(s.id)} />{s.code} · {s.name}
            </label>)}
          </div>
        </div>
      </fieldset>
      {!!Object.keys(sets).length && (
        <fieldset disabled={busy} className="card space-y-3 p-4">
          <div className="flex flex-wrap items-end gap-3">
            <label className="grid gap-1 text-sm">Soru seti hazırlanan ders
              <select className="input" value={active} onChange={(e) => showCourse(e.target.value)}>
                {Object.entries(sets).map(([id, questions]) => <option key={id} value={id}>{subjects.find((s) => s.id === id)?.name} · {questions.length} soru</option>)}
              </select>
            </label>
            <label className="grid gap-1 text-sm">Kazanım
              <select className="input" value={outcome} onChange={(e) => {
                setOutcome(e.target.value); setPage(1); setPool(null); setPoolError("");
              }}>
                <option value="">Tümü</option>
                {activeOutcomes.map((row) => <option value={row.id} key={row.id}>{row.topic}</option>)}
              </select>
            </label>
          </div>
          {!!selected.length && <details className="rounded border border-rule p-2">
            <summary className="cursor-pointer text-sm font-semibold">Seçilen sorular ve basım sırası · {selected.length}</summary>
            <ol className="mt-2 divide-y divide-rule">
              {selected.map((item, index) => <li key={item.id} className="flex items-center justify-between gap-2 py-1 text-sm">
                <span>{index + 1}. {item.content?.stem?.slice(0, 80) || item.topic || "Görselli soru"}</span>
                <div className="flex shrink-0 gap-1">
                  <button type="button" className="btn-secondary" aria-label={`${index + 1}. soruyu yukarı taşı`} disabled={index === 0} onClick={() => {
                    const next = [...selected];
                    [next[index - 1], next[index]] = [next[index], next[index - 1]];
                    updateQuestions(next);
                  }}>↑</button>
                  <button type="button" className="btn-secondary" onClick={() => updateQuestions(selected.filter((q) => q.id !== item.id))}>Çıkar</button>
                </div>
              </li>)}
            </ol>
          </details>}
          {poolError && <p role="alert" className="text-sm text-red-700">{poolError}</p>}
          {!poolError && !pool && <p className="text-sm text-lead">Sorular yükleniyor…</p>}
          {pool && (
            <>
              {pool.items.length ? <ul className="grid gap-2 md:grid-cols-2">
                {pool.items.map((item) => {
                  const image = item.hasImage ? `/api/org/question-bank/questions/${item.id}/image` : null;
                  const key = opticalLetter(item.type, item.answer);
                  const allowed = isOptical(item.type) && !!key && (choices === 5 || key !== "E") && (item.content?.options?.length ?? 0) <= choices;
                  const picked = selectedIds.has(item.id);
                  return (
                    <li key={item.id} className="rounded border border-rule p-2">
                      {item.content || image ? <QuestionView type={item.type} content={item.content ?? { stem: "" }} imageSrc={image} answer={item.answer} compact optical /> : <p className="text-sm">İçerik bulunamadı.</p>}
                      <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-sm">
                        <span>{item.topic}{key && ` · ${key}`}</span>
                        <button type="button" className="btn-secondary" disabled={!picked && (!allowed || selected.length >= 120)} onClick={() =>
                          updateQuestions(picked ? selected.filter((q) => q.id !== item.id) : [...selected, item])}>
                          {picked ? "Çıkar" : allowed ? "Seç" : "Biçime uygun değil"}
                        </button>
                      </div>
                    </li>
                  );
                })}
              </ul> : <p className="text-sm text-lead">Bu süzgeçte onaylı soru bulunamadı.</p>}
              <div className="flex items-center gap-2">
                <button type="button" className="btn-secondary" disabled={page <= 1} onClick={() => { setPool(null); setPage(page - 1); }}>Önceki</button>
                <span className="text-sm">{page}. sayfa</span>
                <button type="button" className="btn-secondary" disabled={!pool.more} onClick={() => { setPool(null); setPage(page + 1); }}>Sonraki</button>
              </div>
            </>
          )}
        </fieldset>
      )}
      <button className="btn-secondary" disabled={busy || !studentIds.length || !Object.keys(sets).length}>Kitapçıkları önizle</button>
      {error && <p role="alert" className="text-sm font-medium text-red-700">{error}</p>}
      {preview && (
        <section className="card space-y-3 p-4">
          <h2 className="font-semibold">Kitapçık önizlemesi · {preview.ready}/{preview.participants.length} öğrenci</h2>
          {preview.problems.map((problem) => <p role="alert" className="text-sm text-red-700" key={problem}>{problem}</p>)}
          <ul className="max-h-72 divide-y divide-rule overflow-auto text-sm">
            {preview.participants.map((p) => <li key={p.id} className="py-2">
              <b>{p.name}</b> · {p.questionCount ? `${p.subjectIds.length - p.missing.length} ders, ${p.questionCount} soru` : "Kitapçık oluşmayacak"}
              {!!p.missing.length && <p className="text-amber-800">Soru seti eksik · {p.missing.map((id) => preview.subjects.find((s) => s.id === id)?.name).join(", ")}</p>}
            </li>)}
          </ul>
          <button type="button" className="btn-primary" disabled={busy || !preview.approval} onClick={() => void submit(true)}>Denemeyi ve kitapçıkları kaydet</button>
        </section>
      )}
    </form>
  );
}
