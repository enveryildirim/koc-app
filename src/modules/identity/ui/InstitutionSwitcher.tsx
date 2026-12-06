"use client";

import { useState } from "react";
import { send } from "@/shared/ui/request";

type Choice = { id: string; name: string; role: "OWNER" | "MEMBER" };

export default function InstitutionSwitcher({ institutions, activeId, fromPanel = false }: {
  institutions: Choice[]; activeId: string | null; fromPanel?: boolean;
}) {
  const [selected, setSelected] = useState(activeId ?? "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  if (!institutions.length || (institutions.length === 1 && activeId)) return null;

  return (
    <form className="space-y-1.5" onSubmit={async (e) => {
      e.preventDefault();
      setBusy(true);
      setError("");
      const r = await send<{ role?: string }>("/api/auth/institution", "POST", { institutionId: selected });
      if (!r.ok) {
        setError(r.error);
        setBusy(false);
        return;
      }
      window.location.assign(fromPanel && r.data.role === "OWNER" ? "/kurum" : "/sorular?view=org");
    }}>
      <label className="block text-xs font-semibold text-lead">
        Aktif kurum
        <select className="input mt-1 w-full" value={selected} onChange={(e) => setSelected(e.target.value)} disabled={busy}>
          {!activeId && <option value="">Kurum seçin</option>}
          {institutions.map((institution) => <option key={institution.id} value={institution.id}>{institution.name}</option>)}
        </select>
      </label>
      {selected && selected !== activeId && <button className="btn-secondary w-full" disabled={busy}>Kurum değiştir</button>}
      {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
    </form>
  );
}
