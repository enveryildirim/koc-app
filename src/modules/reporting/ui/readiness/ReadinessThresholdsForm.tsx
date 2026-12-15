"use client";
/** Hazırlık eşikleri (kurum yöneticisi): "Hazır" eşiği ve AÖL geçme puanı. */
import { useState } from "react";
import { useRouter } from "next/navigation";
import { send } from "@/shared/ui/request";
import { READINESS_DEFAULTS, type ReadinessThresholds } from "@/modules/reporting";

export default function ReadinessThresholdsForm({ initial }: { initial: ReadinessThresholds }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ text: string; error?: boolean }>();

  async function save(value: ReadinessThresholds) {
    setBusy(true);
    setMsg(undefined);
    const r = await send<{ thresholds: ReadinessThresholds }>("/api/org/settings/readiness", "PUT", value);
    setBusy(false);
    if (!r.ok) return setMsg({ text: r.error, error: true });
    setMsg({ text: "Kaydedildi." });
    router.refresh();
  }

  return (
    <form className="flex flex-wrap items-end gap-3" onSubmit={(e) => {
      e.preventDefault();
      const data = new FormData(e.currentTarget);
      void save({ ready: Number(data.get("ready")), pass: Number(data.get("pass")) });
    }}>
      <label className="label">“Hazır” eşiği
        <input className="input mt-1 w-24" name="ready" type="number" min={1} max={100} defaultValue={initial.ready} required />
      </label>
      <label className="label">Geçme puanı
        <input className="input mt-1 w-24" name="pass" type="number" min={0} max={99} defaultValue={initial.pass} required />
      </label>
      <button className="btn-primary" disabled={busy}>Eşikleri kaydet</button>
      {(initial.ready !== READINESS_DEFAULTS.ready || initial.pass !== READINESS_DEFAULTS.pass) && (
        <button type="button" className="btn-secondary" disabled={busy} onClick={() => void save(READINESS_DEFAULTS)}>
          Varsayılana dön ({READINESS_DEFAULTS.ready} / {READINESS_DEFAULTS.pass})
        </button>
      )}
      {msg && <p role={msg.error ? "alert" : "status"} className={`basis-full text-sm ${msg.error ? "text-red-700" : "text-emerald-700"}`}>{msg.text}</p>}
    </form>
  );
}
