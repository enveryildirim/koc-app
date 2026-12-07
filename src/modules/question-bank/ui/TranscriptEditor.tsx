import { useState } from "react";
import { useRouter } from "next/navigation";
import { send as request } from "@/shared/ui/request";
import { API, type GridItem } from "./gridShared";

/**
 * Kesilmiş sorunun metni (arama ve benzer soru bulma için; kitapçıkta soru yine görsel basılır).
 * Yapay zekâ ile çıkarılmışsa işaret edilir; öğretmen düzeltip kaydedebilir (sonra "elle" sayılır).
 */
export default function TranscriptEditor({ q }: { q: GridItem }) {
  const router = useRouter();
  const [stem, setStem] = useState(q.transcript?.stem ?? "");
  const [options, setOptions] = useState((q.transcript?.options ?? []).join("\n"));
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const mc = q.type === "MC";
  const initial = { stem: q.transcript?.stem ?? "", options: (q.transcript?.options ?? []).join("\n") };
  const dirty = stem.trim() !== initial.stem.trim() || (mc && options.trim() !== initial.options.trim());
  async function save() {
    setBusy(true);
    setMsg(null);
    const r = await request(`${API}/${q.id}/transcript`, "PUT", { stem, options: mc ? options.split("\n").map((o) => o.trim()).filter(Boolean) : undefined });
    setBusy(false);
    if (!r.ok) return setMsg({ ok: false, text: r.error });
    setMsg({ ok: true, text: stem.trim() ? "Metin kaydedildi." : "Metin silindi." });
    router.refresh();
  }
  return (
    <div className="space-y-2 rounded-md px-3 py-2.5 ring-1 ring-rule">
      <div className="flex items-baseline gap-2">
        <span className="text-xs text-lead">Soru metni <span className="text-lead/80">(arama ve benzer soru için; kitapçıkta görsel basılır)</span></span>
        {q.transcriptBy === "AI" && <span className="ml-auto shrink-0 text-xs text-amber-800">yapay zekâ ile çıkarıldı · kontrol edin</span>}
      </div>
      <textarea dir="auto" className="input min-h-20 resize-y" value={stem} onChange={(e) => setStem(e.target.value)} placeholder="Görseldeki soru kökünü yazın." />
      {mc && (
        <label className="block">
          <span className="text-xs text-lead">Şıklar (her satıra bir şık, harfsiz)</span>
          <textarea dir="auto" className="input min-h-16 resize-y" value={options} onChange={(e) => setOptions(e.target.value)} />
        </label>
      )}
      <div className="flex items-center gap-2">
        <button type="button" className="btn-primary py-1" disabled={busy || !dirty} onClick={save}>Kaydet</button>
        {msg && <span className={`text-xs ${msg.ok ? "text-emerald-700" : "text-red-700"}`}>{msg.text}</span>}
      </div>
    </div>
  );
}
