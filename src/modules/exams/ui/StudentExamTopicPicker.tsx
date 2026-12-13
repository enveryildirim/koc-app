"use client";

import { useState } from "react";
import { gradeName, type SimilarMap } from "./bankExam";
import { distributeTaughtTopics, pickStudentTopics, questionsForCourse, studentTopicRows, type StudentExamSetup } from "./studentExamTopics";
import type { BankExamBuilderState } from "./useBankExamBuilder";

type Request = { total: number; counts?: Record<string, number> };
const sum = (values: Record<string, number>) => Object.values(values).reduce((total, value) => total + value, 0);
const questionCount = (value: number) => Math.max(0, Math.min(120, Math.floor(value || 0)));

export default function StudentExamTopicPicker({ b, setup, similar }: { b: BankExamBuilderState; setup: StudentExamSetup; similar: SimilarMap }) {
  const [requests, setRequests] = useState<Record<string, Request>>({});
  const [status, setStatus] = useState<{ text: string; warning: boolean } | null>(null);
  const selected = new Set(b.secs.flatMap((section) => section.items));
  const eligible = [...b.byId.values()].filter((q) => (!q.selectionOnly || selected.has(q.id)) && !b.issueOf(q));
  const courses = setup.courses.map((course) => {
    const questions = questionsForCourse(course, eligible);
    const inSection = new Set(b.secs.find((section) => section.name === course.name)?.items ?? []);
    const rows = studentTopicRows(course, b.meta.date, questions, selected, inSection);
    const request = requests[course.key] ?? { total: 0 };
    const counts = request.counts ?? distributeTaughtTopics(request.total, rows);
    return { course, questions, inSection, rows, request, counts, remaining: Math.max(0, request.total - sum(counts)) };
  });
  const total = courses.reduce((total, { request }) => total + request.total, 0);

  function update(key: string, request: Request) {
    setRequests((previous) => ({ ...previous, [key]: request }));
    setStatus(null);
  }

  function suggest() {
    const chosen = new Set(selected);
    const warnings: string[] = [];
    const additions = courses.flatMap(({ course, rows, counts, questions, inSection }) => {
      const { picked, short } = pickStudentTopics(rows, counts, questions, similar, chosen);
      if (short.length) warnings.push(`${course.name} · ${short.join(". ")}`);
      if (inSection.size + picked.length > 120 || chosen.size + picked.length > 180) {
        warnings.push(`${course.name}: Bir derse en çok 120, denemeye toplam 180 soru eklenebilir`);
        return [];
      }
      picked.forEach((id) => chosen.add(id));
      return picked.length ? [{ course, ids: picked }] : [];
    });

    b.addStudentCourseSections(additions);
    const added = chosen.size - selected.size;
    const incomplete = warnings.length > 0 || courses.some(({ remaining }) => remaining > 0);
    const text = added ? `${added} soru ders bölümlerine eklendi.` : incomplete ? "Soru eklenemedi." : "İstenen sorular zaten denemede.";
    setStatus({ warning: incomplete, text: [text, ...warnings].join(" · ") });
  }

  return (
    <section className="card mb-4 overflow-hidden" aria-labelledby="student-exam-topics">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-rule px-4 py-3">
        <div>
          <h2 id="student-exam-topics" className="card-title">Ders ve konu dağılımı</h2>
          <p className="mt-0.5 text-sm text-lead">İşlenen konulardan soru önerin veya konu başına sayıyı belirleyin.</p>
        </div>
        <div className="flex items-center gap-3">
          {total > 0 && <span className="num text-sm text-lead">{total} soru istendi</span>}
          <button type="button" className="btn-primary" onClick={suggest} disabled={!total || !b.meta.date}>Soruları öner</button>
        </div>
      </div>
      <ul className="divide-y divide-rule">
        {courses.map(({ course, inSection, rows, request, counts, remaining }) => (
          <li key={course.key} className="px-4 py-3">
            <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
              <div>
                <h3 className="text-sm font-semibold">{course.name}</h3>
                <p className="mt-0.5 text-xs text-lead">{[...course.classes, course.grade ? gradeName(course.grade) : "Düzey girilmemiş"].join(" · ")}</p>
              </div>
              <label className="flex items-center gap-2 text-sm text-lead">
                Soru adedi
                <input type="number" min={0} max={120} className="input num w-20 text-center" aria-label={`${course.name} soru adedi`} value={request.total || ""} placeholder="0" onChange={(event) => update(course.key, { total: questionCount(event.currentTarget.valueAsNumber) })} />
              </label>
            </div>
            <div className="mt-2 flex flex-wrap items-baseline gap-x-4 gap-y-1 text-sm">
              <button type="button" className="text-lead underline decoration-rule underline-offset-4 hover:text-graphite" onClick={() => {
                b.addStudentCourseSections([{ course, ids: [] }]);
                document.getElementById("sinav-soru-havuzu")?.focus();
              }}>Havuzda seç</button>
              {inSection.size > 0 && <span className="num text-lead">{inSection.size} seçildi</span>}
              {remaining > 0 && <span className="text-amber-800 dark:text-amber-200">{remaining} soru konuya dağıtılamadı</span>}
            </div>
            <details className="mt-2 text-sm">
              <summary className="w-fit cursor-pointer font-semibold text-brand-700">Konu seç</summary>
              {rows.length ? (
                <div className="mt-2 border-t border-rule">
                  <div className="flex flex-wrap items-center justify-between gap-2 py-2">
                    {!rows.some((row) => row.done) && <p className="text-xs text-lead">Bu tarihe kadar işlenmiş konu kaydı yok. Konuları aşağıdan seçebilirsiniz.</p>}
                    <button type="button" className="btn-secondary ml-auto px-2 text-xs" onClick={() => update(course.key, { total: request.total })} disabled={!request.total || !rows.some((row) => row.done)}>İşlenen konulardan dağıt</button>
                  </div>
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-sm">
                      <thead className="bg-paper text-xs text-lead">
                        <tr><th className="px-2 py-2">Konu</th><th className="hidden px-2 py-2 sm:table-cell">Durum</th><th className="px-2 py-2 text-right">Havuzda</th><th className="px-2 py-2 text-right">Denemeye</th></tr>
                      </thead>
                      <tbody className="divide-y divide-rule">
                        {rows.map((row) => {
                          const count = counts[row.key] ?? 0;
                          const available = row.available + row.added;
                          const progress = row.done ? "İşlendi" : row.planned ? "Henüz işlenmedi" : "Plan kaydı yok";
                          return (
                            <tr key={row.key}>
                              <th scope="row" className="px-2 py-1.5 font-medium [overflow-wrap:anywhere]">
                                {row.name}
                                <span className="mt-0.5 block text-xs font-normal text-lead sm:hidden">{progress}</span>
                              </th>
                              <td className="hidden px-2 py-1.5 text-xs text-lead sm:table-cell">{progress}</td>
                              <td className="num px-2 py-1.5 text-right text-lead">{available}</td>
                              <td className="px-2 py-1.5 text-right">
                                <input type="number" min={0} max={120} className="input num inline-block w-16 px-1 text-center" aria-label={`${course.name}, ${row.name} soru adedi`} value={count || ""} placeholder="0" onChange={(event) => {
                                  const next = { ...counts, [row.key]: questionCount(event.currentTarget.valueAsNumber) };
                                  if (sum(next) <= 120) update(course.key, { total: sum(next), counts: next });
                                }} />
                                {count > available && <span className="mt-1 block text-xs text-amber-800 dark:text-amber-200">{count - available} soru eksik</span>}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </div>
              ) : <p className="mt-2 text-lead">{course.grade ? "Bu düzeyde konu kaydı yok. Havuzdan elle soru seçebilirsiniz." : "Konu önermek için sınıfın veya grubun düzeyini girin. Havuzdan elle soru seçebilirsiniz."}</p>}
            </details>
          </li>
        ))}
      </ul>
      {status && <p role="status" className={`border-t border-rule px-4 py-3 text-sm ${status.warning ? "bg-amber-50 text-amber-900 dark:bg-amber-950 dark:text-amber-100" : "bg-paper"}`}>{status.text}</p>}
    </section>
  );
}
