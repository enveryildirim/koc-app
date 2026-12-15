"use client";
import { useState } from "react";
import { Kpi } from "@/shared/ui/kurum";
import type { previewPeriodExam } from "../internal/period-exams";

type Preview = Awaited<ReturnType<typeof previewPeriodExam>>;
type Participant = Preview["participants"][number];

/** Kitapçığı oluşmayan öğrencinin nedeni: seçilen derslerin hiçbirine kayıtlı değil ya da kayıtlı olduğu derslerin seti boş. */
function reason(p: Participant) {
  if (p.questionCount > 0) return p.missing.length ? "missing" : "ready";
  return p.subjectIds.length ? "missing" : "outside";
}

const FILTERS = [
  { key: "", label: "Tümü" },
  { key: "ready", label: "Kitapçık oluşacak" },
  { key: "missing", label: "Soru seti eksik" },
  { key: "outside", label: "Kapsama girmedi" },
] as const;

/**
 * Önizleme (3. adım): kaç kitapçık oluşacağı, eksik setler ve kapsam dışı öğrenciler ayrı sayılır.
 * Ders sırası ve örnek kitapçığın soru aralıkları onaydan önce görünür. `courseCounts`: kapsamdaki derslerin basım sırasıyla soru sayısı.
 */
export default function PeriodExamPreview({ preview, courseCounts, busy, onOpenCourse, onCreate }: {
  preview: Preview;
  courseCounts: { id: string; name: string; count: number }[];
  busy: boolean;
  onOpenCourse: (id: string) => void;
  onCreate: () => void;
}) {
  const [filter, setFilter] = useState<(typeof FILTERS)[number]["key"]>("");
  const rows = preview.participants.map((p) => ({ ...p, reason: reason(p) }));
  const count = (key: string) => rows.filter((p) => p.reason === key || (key === "ready" && p.questionCount > 0)).length;
  const missingOnly = rows.filter((p) => p.reason === "missing").length;
  const outside = count("outside");
  const shown = rows.filter((p) => !filter || (filter === "ready" ? p.questionCount > 0 : p.reason === filter));
  const names = new Map(preview.subjects.map((s) => [s.id, s.name]));
  const order = courseCounts.filter((c) => c.count > 0);
  // Öğrencinin kitapçığında dersler basım sırasıyla, numaralar yalnızca kendi dersleri üzerinden sürer.
  const ranges = (p: Participant) => {
    let start = 1;
    return order.filter((c) => p.subjectIds.includes(c.id)).map((c) => {
      const range = `${c.name} ${start}–${start + c.count - 1}`;
      start += c.count;
      return range;
    });
  };
  const sample = rows.find((p) => p.questionCount > 0);

  return (
    <section className="card space-y-4 p-4" aria-labelledby="period-preview">
      <h2 id="period-preview" className="font-semibold">3. Kitapçık önizlemesi</h2>
      <div className="grid grid-cols-2 gap-2 md:grid-cols-4">
        <Kpi label="Oluşacak kitapçık" value={`${preview.ready}/${rows.length}`} />
        <Kpi label="Soru seti eksik" value={missingOnly} hint="Bazı dersleri boş kalan öğrenci" />
        <Kpi label="Kapsama girmedi" value={outside} hint="Seçilen derslerde kaydı yok" />
        <Kpi label="Ders" value={order.length} hint={`${order.reduce((sum, c) => sum + c.count, 0)} soru`} />
      </div>
      {preview.problems.map((problem) => <p role="alert" className="text-sm font-medium text-red-700" key={problem}>{problem}</p>)}
      {order.length > 0 && <div className="text-sm">
        <h3 className="font-medium">Kitapçıkta ders sırası</h3>
        <p className="text-lead">{order.map((c, i) => `${i + 1}. ${c.name} (${c.count} soru)`).join(" · ")}</p>
        {sample && <p className="mt-1 text-lead">Örnek kitapçık · {sample.name}: {ranges(sample).join(", ")}. Her öğrencinin soru numaraları yalnızca kendi dersleri üzerinden sürer.</p>}
      </div>}
      <nav className="flex flex-wrap gap-1" aria-label="Önizleme süzgeci">
        {FILTERS.map(({ key, label }) => <button type="button" key={key} onClick={() => setFilter(key)} aria-pressed={filter === key}
          className={filter === key ? "btn-primary px-3 py-1.5 text-xs" : "btn-secondary px-3 py-1.5 text-xs"}>{label} · {key ? count(key) : rows.length}</button>)}
      </nav>
      <ul className="max-h-80 divide-y divide-rule overflow-auto text-sm">
        {shown.map((p) => <li key={p.id} className="py-2">
          <b>{p.name}</b> <span className="text-lead">· {p.studentNo}</span>
          <span className="block text-lead">
            {p.questionCount > 0 ? `${p.subjectIds.length - p.missing.length} ders, ${p.questionCount} soru · ${ranges(p).join(", ")}`
              : p.reason === "outside" ? "Kitapçık oluşmayacak · Seçilen derslerin hiçbirine kayıtlı değil" : "Kitapçık oluşmayacak · Derslerinin soru seti boş"}
          </span>
          {!!p.missing.length && <span className="mt-1 flex flex-wrap items-center gap-1 text-amber-800">Soru seti eksik:
            {p.missing.map((id) => <button type="button" key={id} className="underline underline-offset-2" onClick={() => onOpenCourse(id)}>{names.get(id) ?? id}</button>)}
          </span>}
        </li>)}
        {!shown.length && <li className="py-2 text-lead">Bu süzgece uyan öğrenci yok.</li>}
      </ul>
      <div className="flex flex-wrap items-center gap-3 border-t border-rule pt-3">
        <button type="button" className="btn-primary" disabled={busy || !preview.approval} onClick={onCreate}>Denemeyi ve kitapçıkları oluştur</button>
        <p className="text-sm text-lead">Oluşturduktan sonra sorular ve basım sırası sabitlenir. İçerik değişikliği için deneme yeni taslağa kopyalanır.</p>
      </div>
    </section>
  );
}
