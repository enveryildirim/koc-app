"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { send } from "@/shared/ui/request";

export default function PeriodExamKey({ examId, subjectId, name, original, current, version, choices }: {
  examId: string;
  subjectId: string;
  name: string;
  original: string;
  current: string;
  version: string;
  choices: number;
}) {
  const router = useRouter();
  const [key, setKey] = useState(current);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function save() {
    setBusy(true);
    setError("");
    const result = await send(`/api/org/exams/personalized/${examId}/key`, "PATCH", { subjectId, key, version });
    setBusy(false);
    if (result.ok) router.refresh();
    else setError(result.error);
  }

  return (
    <form className="space-y-1" onSubmit={(event) => { event.preventDefault(); void save(); }}>
      <label className="grid gap-1 text-sm">{name}
        <input className="input font-mono" value={key} maxLength={current.length} disabled={busy} autoComplete="off" spellCheck={false}
          onChange={(event) => setKey(event.target.value.toUpperCase().replace(new RegExp(`[^A-${choices === 4 ? "D" : "E"}?]`, "g"), ""))} />
      </label>
      {original !== current && <p className="text-xs text-lead">İlk anahtar <code>{original}</code></p>}
      {error && <p className="text-sm text-red-700" role="alert">{error}</p>}
      <button className="btn-secondary" disabled={busy || key === current || key.length !== current.length}>Anahtarı güncelle</button>
    </form>
  );
}
