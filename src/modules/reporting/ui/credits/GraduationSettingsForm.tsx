"use client";
/** Mezuniyet ayarları (kurum yöneticisi): mezuniyet için gereken kredi ve dönemde alınabilecek en çok kredi. */
import { useState } from "react";
import { useRouter } from "next/navigation";
import { send } from "@/shared/ui/request";
import { GRADUATION_DEFAULTS, type GraduationSettings } from "@/modules/reporting";

export default function GraduationSettingsForm({ initial }: { initial: GraduationSettings }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ text: string; error?: boolean }>();

  async function save(value: GraduationSettings) {
    setBusy(true);
    setMsg(undefined);
    const r = await send<{ settings: GraduationSettings }>("/api/org/settings/graduation", "PUT", value);
    setBusy(false);
    if (!r.ok) return setMsg({ text: r.error, error: true });
    setMsg({ text: "Kaydedildi." });
    router.refresh();
  }

  const changed = initial.required !== GRADUATION_DEFAULTS.required || initial.termMax !== GRADUATION_DEFAULTS.termMax;
  return (
    <form className="flex flex-wrap items-end gap-3" onSubmit={(e) => {
      e.preventDefault();
      const data = new FormData(e.currentTarget);
      void save({ required: Number(data.get("required")), termMax: Number(data.get("termMax")) });
    }}>
      <label className="label">Mezuniyet kredisi
        <input className="input mt-1 w-24" name="required" type="number" min={1} max={400} defaultValue={initial.required} required />
      </label>
      <label className="label">Dönemde en çok kredi
        <input className="input mt-1 w-24" name="termMax" type="number" min={1} max={100} defaultValue={initial.termMax} required />
      </label>
      <button className="btn-primary" disabled={busy}>Kaydet</button>
      {changed && (
        <button type="button" className="btn-secondary" disabled={busy} onClick={() => void save(GRADUATION_DEFAULTS)}>
          Varsayılana dön ({GRADUATION_DEFAULTS.required} / {GRADUATION_DEFAULTS.termMax})
        </button>
      )}
      {msg && <p role={msg.error ? "alert" : "status"} className={`basis-full text-sm ${msg.error ? "text-red-700" : "text-emerald-700"}`}>{msg.text}</p>}
    </form>
  );
}
