"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { send } from "@/shared/ui/request";
import { PRIOR_CREDIT_MAX } from "../official-results";

/** Öğrencinin önceki kredisi (kurum yöneticisi): Enter ya da odaktan çıkınca kaydeder; boş bırakılırsa silinir. */
export default function PriorCreditInput({ studentId, initial }: { studentId: string; initial: number | null }) {
  const router = useRouter();
  const [saved, setSaved] = useState(initial);
  const [text, setText] = useState(initial === null ? "" : String(initial));
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function save() {
    const trimmed = text.trim();
    const value = trimmed ? Number(trimmed) : null;
    if (value !== null && (!Number.isInteger(value) || value < 0 || value > PRIOR_CREDIT_MAX)) {
      setError(`0–${PRIOR_CREDIT_MAX} arası tam sayı`);
      return;
    }
    setError("");
    if (value === saved) return;
    setBusy(true);
    const r = await send("/api/org/prior-credits", "PUT", { studentId, priorCredit: value });
    setBusy(false);
    if (!r.ok) return setError(r.error);
    setSaved(value);
    router.refresh();
  }

  return (
    <span className="inline-flex items-center gap-2">
      <input className="input w-20 py-1 text-center" inputMode="numeric" aria-label="Önceki kredi" placeholder="—" value={text} disabled={busy}
        aria-invalid={!!error} onChange={(e) => setText(e.target.value)} onBlur={() => void save()}
        onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); void save(); } }} />
      {error && <span role="alert" className="text-xs text-red-700">{error}</span>}
    </span>
  );
}
