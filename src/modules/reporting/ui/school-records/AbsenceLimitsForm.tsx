"use client";
/** Okul devamsızlık sınırı (kurum yöneticisi): yıllık özürsüz ve toplam gün, kaç gün kala uyarılacağı. */
import { useState } from "react";
import { useRouter } from "next/navigation";
import { send } from "@/shared/ui/request";
import { ABSENCE_LIMIT_DEFAULTS, type AbsenceLimits } from "@/modules/enrollment";

export default function AbsenceLimitsForm({ initial }: { initial: AbsenceLimits }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ text: string; error?: boolean }>();

  async function save(value: AbsenceLimits) {
    setBusy(true);
    setMsg(undefined);
    const r = await send<{ settings: AbsenceLimits }>("/api/org/settings/school-absence-limits", "PUT", value);
    setBusy(false);
    if (!r.ok) return setMsg({ text: r.error, error: true });
    setMsg({ text: "Kaydedildi." });
    router.refresh();
  }

  const changed = (Object.keys(ABSENCE_LIMIT_DEFAULTS) as (keyof AbsenceLimits)[]).some((k) => initial[k] !== ABSENCE_LIMIT_DEFAULTS[k]);
  const d = ABSENCE_LIMIT_DEFAULTS;
  return (
    <form className="flex flex-wrap items-end gap-3" onSubmit={(e) => {
      e.preventDefault();
      const data = new FormData(e.currentTarget);
      void save({ unexcused: Number(data.get("unexcused")), total: Number(data.get("total")), warnWithin: Number(data.get("warnWithin")) });
    }}>
      <label className="label">Özürsüz sınır (gün)
        <input className="input mt-1 w-24" name="unexcused" type="number" min={1} max={365} defaultValue={initial.unexcused} required />
      </label>
      <label className="label">Toplam sınır (gün)
        <input className="input mt-1 w-24" name="total" type="number" min={1} max={365} defaultValue={initial.total} required />
      </label>
      <label className="label">Kaç gün kala uyarılsın
        <input className="input mt-1 w-24" name="warnWithin" type="number" min={0} max={30} defaultValue={initial.warnWithin} required />
      </label>
      <button className="btn-primary" disabled={busy}>Kaydet</button>
      {changed && (
        <button type="button" className="btn-secondary" disabled={busy} onClick={() => void save(d)}>
          Varsayılana dön ({d.unexcused} / {d.total} / {d.warnWithin})
        </button>
      )}
      {msg && <p role={msg.error ? "alert" : "status"} className={`basis-full text-sm ${msg.error ? "text-red-700" : "text-emerald-700"}`}>{msg.text}</p>}
    </form>
  );
}
