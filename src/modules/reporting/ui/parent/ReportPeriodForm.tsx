"use client";
/** Veli raporunun sıklığı (kurum yöneticisi): haftalık, haftada iki ya da iki haftada bir. */
import { useState } from "react";
import { useRouter } from "next/navigation";
import { send } from "@/shared/ui/request";
import { REPORT_PERIODS, type ReportPeriod } from "../../weekly";

export default function ReportPeriodForm({ initial, fallback }: { initial: ReportPeriod; fallback: ReportPeriod }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function save(period: ReportPeriod) {
    setBusy(true);
    setError("");
    const r = await send<{ period: ReportPeriod }>("/api/org/settings/parent-report-period", "PUT", { period });
    setBusy(false);
    if (!r.ok) return setError(r.error);
    // Aralık değişti: sayfa yeni sıklığın son aralığıyla açılır
    router.push(`${window.location.pathname}?${new URLSearchParams([...new URLSearchParams(window.location.search)].filter(([k]) => k !== "week"))}`);
    router.refresh();
  }

  return (
    <label className="flex items-center gap-2 text-sm">
      <span className="font-medium text-lead">Rapor sıklığı</span>
      <select className="input w-auto py-1 text-sm" value={initial} disabled={busy} onChange={(e) => void save(e.target.value as ReportPeriod)}>
        {(Object.keys(REPORT_PERIODS) as ReportPeriod[]).map((k) => (
          <option key={k} value={k}>{REPORT_PERIODS[k]}{k === fallback ? " (varsayılan)" : ""}</option>
        ))}
      </select>
      {error && <span role="alert" className="text-red-700">{error}</span>}
    </label>
  );
}
