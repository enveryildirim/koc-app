"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { send } from "@/shared/ui/request";

export default function PeriodExamEntry({ examId, studentId, sections, answers, version, choices }: {
  examId: string;
  studentId: string;
  sections: { name: string; count: number }[];
  answers: string | null;
  version: string | null;
  choices: number;
}) {
  const router = useRouter();
  const [values, setValues] = useState(() => {
    let offset = 0;
    return sections.map((s) => {
      const value = answers?.slice(offset, offset + s.count).replace(/ /g, "-") ?? "";
      offset += s.count;
      return value;
    });
  });
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [saved, setSaved] = useState(false);
  const complete = sections.every((section, i) => values[i].length === section.count);
  const end = choices === 4 ? "D" : "E";

  async function save() {
    setBusy(true);
    setError("");
    const result = await send(
      `/api/org/exams/personalized/${examId}/answers/${studentId}`, "PUT", { answers: values.join(""), version },
    );
    setBusy(false);
    if (result.ok) {
      setSaved(true);
      router.refresh();
    } else setError(result.error);
  }

  let offset = 0;
  return (
    <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); if (complete) void save(); }}>
      <p className="text-sm text-lead">Cevapları basılı soru sırasıyla girin. A–{end} şıkları, – boşu, * çift işareti gösterir.</p>
      <fieldset disabled={busy} className="grid gap-2 lg:grid-cols-2">
        {sections.map((section, i) => {
          const start = offset + 1;
          offset += section.count;
          return (
            <label className="grid gap-1 text-sm" key={i}>
              {section.name} · {start}–{offset}. sorular
              <input className="input font-mono" value={values[i]} maxLength={section.count} autoComplete="off" spellCheck={false}
                onChange={(e) => {
                  const value = e.target.value.toUpperCase().replace(/ /g, "-").replace(new RegExp(`[^A-${end}*.-]`, "g"), "");
                  setValues((old) => old.map((entry, j) => i === j ? value : entry));
                  setSaved(false);
                }} />
            </label>
          );
        })}
      </fieldset>
      {error && <p className="text-sm text-red-700" role="alert">{error}</p>}
      {saved && <p className="text-sm text-emerald-700" role="status">Sonuç kaydedildi.</p>}
      <button className="btn-primary" disabled={busy || !complete}>{answers === null ? "Sonucu kaydet" : "Sonucu güncelle"}</button>
    </form>
  );
}
