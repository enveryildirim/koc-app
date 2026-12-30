"use client";
import { useState } from "react";
import Link from "next/link";
import { send } from "@/shared/ui/request";
import { EVALUATION_LIMITS, slugKey } from "../../term-report";
import type { TermCommentSource } from "../../internal/term-report";

type StudentCommentRow = {
  id: string;
  name: string;
  studentNo: string;
  metrics: { label: string; value: string }[];
  comments: Record<string, string>;
};

type SaveState = "saving" | "saved" | "error";

export default function CommentCollector({
  termId,
  sources: initialSources,
  students: initialStudents,
  previewBase,
}: {
  termId: string;
  sources: TermCommentSource[];
  students: StudentCommentRow[];
  previewBase: string;
}) {
  const [sources, setSources] = useState<TermCommentSource[]>(initialSources);
  const [activeKey, setActiveKey] = useState<string>(initialSources[0]?.key ?? "mentor");
  const [students, setStudents] = useState<StudentCommentRow[]>(initialStudents);
  const [state, setState] = useState<Record<string, SaveState>>({});
  const [newLabel, setNewLabel] = useState("");
  const [addingSource, setAddingSource] = useState(false);
  const [error, setError] = useState("");

  const activeSource = sources.find((s) => s.key === activeKey) ?? sources[0];

  async function save(studentId: string, body: string) {
    if (!activeSource) return;
    const key = activeSource.key;
    const trimmed = body.trim();
    const cellKey = `${studentId}:${key}`;
    setStudents((list) =>
      list.map((s) => {
        if (s.id !== studentId) return s;
        const next = { ...s.comments };
        if (trimmed) next[key] = trimmed;
        else delete next[key];
        return { ...s, comments: next };
      }),
    );
    setState((st) => ({ ...st, [cellKey]: "saving" }));
    setError("");
    const r = await send("/api/org/term-reports/comments", "PUT", {
      termId,
      studentId,
      sourceKey: key,
      label: activeSource.label,
      body: trimmed,
    });
    setState((st) => ({ ...st, [cellKey]: r.ok ? "saved" : "error" }));
    if (!r.ok) setError(r.error);
  }

  function addCustomSource() {
    const label = newLabel.trim();
    if (!label) return;
    let key = `custom:${slugKey(label)}`;
    let i = 2;
    while (sources.some((s) => s.key === key)) {
      key = `custom:${slugKey(label)}_${i}`;
      i++;
    }
    const next: TermCommentSource = { key, label };
    setSources((prev) => [...prev, next]);
    setActiveKey(key);
    setNewLabel("");
    setAddingSource(false);
  }

  const filledCount = (key: string) => students.filter((s) => (s.comments[key] ?? "").trim().length > 0).length;

  return (
    <div className="space-y-4">
      {error && <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700 ring-1 ring-red-200">{error}</p>}

      {/* Kaynak / rol seçici ve tamamlanma sayıları */}
      <div className="card p-3.5">
        <div className="flex flex-wrap items-center gap-2">
          {sources.map((src) => {
            const active = src.key === activeSource?.key;
            const count = filledCount(src.key);
            return (
              <button
                key={src.key}
                type="button"
                onClick={() => setActiveKey(src.key)}
                className={`rounded-md px-3 py-1.5 text-xs font-semibold ring-1 transition ${
                  active ? "bg-graphite text-surface ring-graphite" : "bg-surface text-lead ring-rule hover:text-graphite"
                }`}
              >
                {src.label}
                <span className={`ml-1.5 rounded px-1 py-0.5 text-[10px] ${active ? "bg-white/20 text-surface" : count === students.length && students.length > 0 ? "bg-emerald-50 text-emerald-700" : "bg-paper text-lead"}`}>
                  {count}/{students.length}
                </span>
              </button>
            );
          })}
          {!addingSource ? (
            <button type="button" className="btn-secondary px-2.5 py-1.5 text-xs" onClick={() => setAddingSource(true)}>
              + Özel görüş başlığı
            </button>
          ) : (
            <div className="flex items-center gap-1.5">
              <input
                className="input w-48 py-1 text-xs"
                placeholder="ör. Rehberlik Görüşü"
                maxLength={80}
                value={newLabel}
                onChange={(e) => setNewLabel(e.target.value)}
                onKeyDown={(e) => { if (e.key === "Enter") addCustomSource(); }}
              />
              <button type="button" className="btn-primary px-2.5 py-1 text-xs" onClick={addCustomSource}>Ekle</button>
              <button type="button" className="btn-secondary px-2 py-1 text-xs" onClick={() => setAddingSource(false)}>Vazgeç</button>
            </div>
          )}
        </div>
        {activeSource?.teacherName && (
          <p className="mt-2 text-xs text-lead">
            Sorumlu: <b className="text-graphite">{activeSource.teacherName}</b>
            {activeSource.key.startsWith("course:") && " · Ders öğretmeni kendi /ogretmen/kanaat ekranından da yazabilir."}
          </p>
        )}
      </div>

      {/* Öğrenci görüş kartları */}
      <div className="space-y-2.5">
        {students.map((s) => {
          const val = activeSource ? (s.comments[activeSource.key] ?? "") : "";
          const cellKey = `${s.id}:${activeSource?.key ?? ""}`;
          const st = state[cellKey];
          return (
            <div key={s.id} className="card p-3.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <Link href={`${previewBase}${s.id}`} className="font-semibold hover:text-brand-600">{s.name}</Link>
                  <span className="ml-2 text-xs text-lead">No {s.studentNo}</span>
                  {st === "saving" && <span className="ml-2 text-xs text-lead">kaydediliyor…</span>}
                  {st === "saved" && <span className="ml-2 text-xs text-emerald-700">kaydedildi ✓</span>}
                  {st === "error" && <span className="ml-2 text-xs text-red-700">kaydedilemedi</span>}
                </div>
                {s.metrics.length > 0 && (
                  <div className="flex flex-wrap gap-1.5">
                    {s.metrics.map((m) => (
                      <span key={m.label} className="rounded bg-paper px-2 py-0.5 text-[11px] text-lead ring-1 ring-rule">
                        {m.label}: <b className="text-graphite">{m.value}</b>
                      </span>
                    ))}
                  </div>
                )}
              </div>
              <textarea
                key={cellKey}
                aria-label={`${s.name} — ${activeSource?.label ?? "Görüş"}`}
                className="input mt-2 text-sm"
                rows={3}
                maxLength={EVALUATION_LIMITS.maxComment}
                defaultValue={val}
                placeholder={`${activeSource?.label ?? "Görüş"} yazın… (alandan çıkınca kaydedilir)`}
                onBlur={(e) => {
                  if (e.target.value.trim() !== val.trim()) void save(s.id, e.target.value);
                }}
              />
            </div>
          );
        })}
      </div>
    </div>
  );
}
