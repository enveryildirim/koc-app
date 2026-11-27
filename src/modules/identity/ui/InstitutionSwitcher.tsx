"use client";

import { useState } from "react";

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
      try {
        const res = await fetch("/api/auth/institution", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ institutionId: selected }),
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error ?? "Kurum değiştirilemedi.");
        window.location.assign(fromPanel && data.role === "OWNER" ? "/kurum" : "/sorular?gorunum=kurum");
      } catch (e) {
        setError(e instanceof Error ? e.message : "Kurum değiştirilemedi.");
        setBusy(false);
      }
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
