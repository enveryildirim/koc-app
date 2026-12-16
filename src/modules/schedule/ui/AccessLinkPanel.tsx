"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { send as request } from "@/shared/ui/request";

/**
 * Öğretmenin kişisel giriş linki: oluştur, kopyala, WhatsApp ile gönder, yenile, kaldır.
 * Link, sahibinin anahtarıdır; yenilenince eski link ve açık oturumlar geçersiz olur. 90 gün kullanılmayan link düşer
 * (`expired`); anahtarı gösterilemeyen link (`token: null`, sunucu anahtarı değişmiş) yenilenmelidir.
 */
type Link = { token: string | null; lastUsedAt: string | null; expired: boolean };

export default function AccessLinkPanel({ teacherId, name, link }: { teacherId: string; name: string; link: Link | null }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState("");
  const url = (t: string) => `${window.location.origin}/o/${t}`;

  async function send(method: "POST" | "DELETE") {
    setBusy(true);
    setError("");
    const r = await request(`/api/org/teachers/${teacherId}/link`, method);
    setBusy(false);
    if (!r.ok) return setError(r.error);
    router.refresh();
  }

  async function copy() {
    if (!link?.token) return;
    try {
      await navigator.clipboard.writeText(url(link.token));
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      prompt("Linki kopyalayın:", url(link.token));
    }
  }

  function whatsapp() {
    if (!link?.token) return;
    const text = `Merhaba ${name}, ders girişleriniz için kişisel bağlantınız (kimseyle paylaşmayın):\n${url(link.token)}`;
    window.open(`https://wa.me/?text=${encodeURIComponent(text)}`, "_blank", "noopener");
  }

  if (!link) {
    return (
      <div className="flex flex-wrap items-center gap-2">
        <button className="btn-secondary whitespace-nowrap py-1" disabled={busy} onClick={() => send("POST")}>Link oluştur</button>
        {error && <span className="text-sm text-red-700">{error}</span>}
      </div>
    );
  }
  const usable = !!link.token && !link.expired;
  return (
    <div className="flex flex-wrap items-center gap-2">
      {usable ? (
        <>
          <button className="btn-secondary py-1" onClick={copy}>{copied ? "Kopyalandı" : "Kopyala"}</button>
          <button className="btn-secondary py-1" onClick={whatsapp}>WhatsApp</button>
        </>
      ) : (
        <span className="text-[12.5px] font-semibold text-red-700">
          {link.expired ? "90 gün kullanılmadığı için geçersiz" : "Link gösterilemiyor"} · yenileyin
        </span>
      )}
      <button
        className="btn-secondary py-1"
        disabled={busy}
        onClick={() => (!usable || confirm(`${name} için yeni link oluşturulsun mu? Eski link çalışmaz olur.`)) && send("POST")}
      >
        Yenile
      </button>
      <button
        className="link-danger ml-1 px-1"
        disabled={busy}
        onClick={() => confirm(`${name} için link kaldırılsın mı? Açık oturumu da kapanır.`) && send("DELETE")}
      >
        Kaldır
      </button>
      <span className="text-[12.5px] text-lead">
        {link.lastUsedAt ? `Son kullanım ${new Date(link.lastUsedAt).toLocaleDateString("tr-TR", { day: "numeric", month: "short" })}` : "Henüz kullanılmadı"}
      </span>
      {error && <span className="text-sm text-red-700">{error}</span>}
    </div>
  );
}
