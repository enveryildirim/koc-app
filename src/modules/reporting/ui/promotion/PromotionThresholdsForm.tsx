"use client";
/** Seviye geçiş önerisinin eşikleri (kurum yöneticisi): devam, şifâhî ortalaması ve ezber. */
import { useState } from "react";
import { useRouter } from "next/navigation";
import { send } from "@/shared/ui/request";
import { PROMOTION_DEFAULTS, type PromotionThresholds } from "@/modules/reporting";

export default function PromotionThresholdsForm({ initial }: { initial: PromotionThresholds }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ text: string; error?: boolean }>();

  async function save(value: PromotionThresholds) {
    setBusy(true);
    setMsg(undefined);
    const r = await send<{ settings: PromotionThresholds }>("/api/org/settings/level-promotion", "PUT", value);
    setBusy(false);
    if (!r.ok) return setMsg({ text: r.error, error: true });
    setMsg({ text: "Kaydedildi." });
    router.refresh();
  }

  const changed = (Object.keys(PROMOTION_DEFAULTS) as (keyof PromotionThresholds)[]).some((k) => initial[k] !== PROMOTION_DEFAULTS[k]);
  return (
    <form className="flex flex-wrap items-end gap-3" onSubmit={(e) => {
      e.preventDefault();
      const data = new FormData(e.currentTarget);
      void save({ minAttendance: Number(data.get("minAttendance")), minOral: Number(data.get("minOral")), minMemorization: Number(data.get("minMemorization")) });
    }}>
      <label className="label">En az devam (%)
        <input className="input mt-1 w-24" name="minAttendance" type="number" min={0} max={100} defaultValue={initial.minAttendance} required />
      </label>
      <label className="label">En az şifâhî ortalaması
        <input className="input mt-1 w-24" name="minOral" type="number" min={0} max={100} defaultValue={initial.minOral} required />
      </label>
      <label className="label">En az ezber (%)
        <input className="input mt-1 w-24" name="minMemorization" type="number" min={0} max={100} defaultValue={initial.minMemorization} required />
      </label>
      <button className="btn-primary" disabled={busy}>Kaydet</button>
      {changed && (
        <button type="button" className="btn-secondary" disabled={busy} onClick={() => void save(PROMOTION_DEFAULTS)}>
          Varsayılana dön (%{PROMOTION_DEFAULTS.minAttendance} / {PROMOTION_DEFAULTS.minOral} / %{PROMOTION_DEFAULTS.minMemorization})
        </button>
      )}
      {msg && <p role={msg.error ? "alert" : "status"} className={`basis-full text-sm ${msg.error ? "text-red-700" : "text-emerald-700"}`}>{msg.text}</p>}
    </form>
  );
}
