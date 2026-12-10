"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { fmtDateTime } from "@/shared/date";
import { send } from "@/shared/ui/request";
import CopyButton from "@/shared/ui/CopyButton";

type Key = { id: string; name: string; prefix: string; createdAt: string; lastUsedAt: string | null; revokedAt: string | null };

const API = "/api/org/api-keys";
// Sunucu ve tarayıcı aynı metni üretsin diye uygulamanın saat dilimiyle
const fmt = (iso: string) => fmtDateTime(iso, { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit", second: undefined });

/** Kurum API anahtarlarını oluşturur, listeler ve iptal eder. Yeni anahtar bir kez gösterilir. */
export default function ApiKeys({ keys }: { keys: Key[] }) {
  const router = useRouter();
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [fresh, setFresh] = useState<{ id: string; name: string; key: string } | null>(null);

  async function create() {
    setBusy(true);
    setMsg(null);
    const r = await send<{ id: string; key: string }>(API, "POST", { name });
    setBusy(false);
    if (!r.ok) return setMsg({ ok: false, text: r.error });
    setFresh({ ...r.data, name: name.trim() });
    setName("");
    router.refresh();
  }

  async function revoke(k: Key) {
    if (!confirm(`“${k.name}” anahtarı iptal edilsin mi? Bu anahtarla bağlanan agent'lar artık havuza erişemez.`)) return;
    const r = await send(`${API}/${k.id}`, "DELETE");
    if (!r.ok) return setMsg({ ok: false, text: r.error });
    if (fresh?.id === k.id) setFresh(null);
    setMsg({ ok: true, text: "Anahtar iptal edildi." });
    router.refresh();
  }

  return (
    <div className="space-y-6">
      <section>
        <h2 className="mb-2 card-title">Yeni anahtar</h2>
        <div className="flex flex-wrap items-end gap-2">
          <label className="min-w-0 flex-1 basis-48">
            <span className="label">Ad <span className="font-normal text-lead">(kim, hangi araçta kullanacak)</span></span>
            <input className="input" value={name} maxLength={80} onChange={(e) => setName(e.target.value)} placeholder="Ör. Ahmet öğretmen, Claude Code" onKeyDown={(e) => e.key === "Enter" && !busy && create()} />
          </label>
          <button className="btn-primary" disabled={busy || !name.trim()} onClick={create}>{busy ? "Oluşturuluyor…" : "Anahtar oluştur"}</button>
        </div>
        {fresh && (
          <div className="mt-3 rounded-md border border-amber-300 bg-amber-50 px-3 py-2.5 text-sm text-amber-950" role="status">
            <p className="font-semibold">“{fresh.name}” anahtarı oluşturuldu. Sayfadan ayrılmadan önce kopyalayın.</p>
            <div className="mt-2 flex flex-wrap items-center gap-2">
              <code className="min-w-0 flex-1 rounded bg-amber-100 px-2 py-1 font-mono text-[13px] [overflow-wrap:anywhere] ring-1 ring-amber-200">{fresh.key}</code>
              <CopyButton value={fresh.key} label="Anahtarı kopyala" />
            </div>
          </div>
        )}
        {msg && <p className={`mt-2 text-sm ${msg.ok ? "text-emerald-700" : "text-red-700"}`}>{msg.text}</p>}
      </section>

      <section>
        <h2 className="mb-2 card-title">Anahtarlar</h2>
        {keys.length === 0 ? (
          <p className="text-sm text-lead">Henüz anahtar yok.</p>
        ) : (
          <ul className="card divide-y divide-rule/70">
            {keys.map((k) => (
              <li key={k.id} className={`flex flex-wrap items-center gap-x-4 gap-y-1 px-3 py-2 text-sm ${k.revokedAt ? "text-lead" : ""}`}>
                <span className="min-w-40 font-semibold">{k.name}</span>
                <code className="font-mono text-xs text-lead">{k.prefix}…</code>
                <span className="text-xs text-lead">oluşturuldu {fmt(k.createdAt)}</span>
                <span className="text-xs text-lead">{k.lastUsedAt ? `son kullanım ${fmt(k.lastUsedAt)}` : "hiç kullanılmadı"}</span>
                {k.revokedAt ? (
                  <span className="ml-auto text-xs">iptal edildi · {fmt(k.revokedAt)}</span>
                ) : (
                  <button type="button" className="link-danger ml-auto" onClick={() => revoke(k)}>İptal et</button>
                )}
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
