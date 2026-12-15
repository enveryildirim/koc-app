"use client";

import { useState } from "react";
import { send } from "@/shared/ui/request";
import { officialOutcome, OFFICIAL_OUTCOME_LABELS, parseOfficialScore } from "../official-results";

const shown = (score: number | null | undefined) => (score === undefined ? "" : score === null ? "G" : String(score));
const tone = { passed: "text-emerald-700", failed: "text-red-700", absent: "text-lead", missing: "text-lead" } as const;

/** Öğrenci kartında tek dersin resmî sınav puanı: sayı, "G" (girmedi) ya da boş (sil). Enter ya da odaktan çıkınca kaydeder. */
export default function OfficialResultInput({ academicYearId, term, studentId, subjectId, label, initial }: {
  academicYearId: string; term: number; studentId: string; subjectId: string; label: string; initial: number | null | undefined;
}) {
  const [saved, setSaved] = useState(initial);
  const [text, setText] = useState(shown(initial));
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function save() {
    const parsed = parseOfficialScore(text);
    if (Number.isNaN(parsed)) {
      setError("0–100 ya da G");
      return;
    }
    if (parsed === saved) {
      setText(shown(saved));
      setError("");
      return;
    }
    setBusy(true);
    const result = await send<{ score?: number | null }>("/api/org/official-results", "PUT", {
      academicYearId, term, studentId, subjectId, score: parsed === undefined ? "clear" : parsed,
    });
    setBusy(false);
    if (!result.ok) {
      setError(result.error);
      return;
    }
    setSaved(parsed);
    setText(shown(parsed));
    setError("");
  }

  const outcome = officialOutcome(saved);
  return (
    <div className="flex items-center gap-2">
      <input
        className="input w-16 py-1 text-center" inputMode="numeric" aria-label={`${label} resmî sınav puanı`} title="Puan (0–100), girmediyse G; silmek için boşaltın"
        value={text} disabled={busy} aria-invalid={!!error}
        onChange={(e) => setText(e.target.value)} onBlur={() => void save()}
        onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); void save(); } }}
      />
      {error ? <span role="alert" className="text-xs text-red-700">{error}</span>
        : outcome !== "missing" && <span className={`text-xs font-semibold ${tone[outcome]}`}>{OFFICIAL_OUTCOME_LABELS[outcome]}</span>}
    </div>
  );
}
