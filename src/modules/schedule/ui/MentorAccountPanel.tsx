"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { send as request } from "@/shared/ui/request";

type Account = { email: string; status: "active" | "invited"; inviteExpiresAt: string | null };

/**
 * Etüt mesulünün hesabı (Personel → Etüt mesulleri): hesap aç, davet bağlantısını gönder / yenile, hesabı kaldır.
 * Mesul e-posta ve şifreyle girer; şifresini davet bağlantısıyla belirler. Bağlantı yalnız üretildiği anda gösterilir
 * (sunucuda düz hâli saklanmaz); kaybolursa yenilenir.
 */
/** `legacyLink`: geçiş dönemi; mesulün eski kişisel linki hâlâ açık (hesap açılınca kendiliğinden kapanır). */
export default function MentorAccountPanel({ teacherId, name, account, legacyLink = false }: { teacherId: string; name: string; account: Account | null; legacyLink?: boolean }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [asking, setAsking] = useState(false);
  const [email, setEmail] = useState("");
  const [token, setToken] = useState<string | null>(null);
  const [notice, setNotice] = useState("");
  const [copied, setCopied] = useState(false);
  const base = `/api/org/teachers/${teacherId}/account`;
  const url = (t: string) => `${window.location.origin}/davet/${t}`;

  async function call(path: string, method: "POST" | "DELETE", body?: unknown) {
    setBusy(true);
    setError("");
    const r = await request<{ token?: string | null }>(path, method, body);
    setBusy(false);
    if (!r.ok) {
      setError(r.error);
      return null;
    }
    return r.data;
  }

  async function open() {
    const d = await call(base, "POST", { email });
    if (!d) return;
    setAsking(false);
    setToken(d.token ?? null);
    setNotice(d.token ? "" : "Bu e-postanın hesabı zaten var; kendi şifresiyle girer.");
    router.refresh();
  }

  async function renew() {
    const d = await call(`${base}/invite`, "POST");
    if (d?.token) setToken(d.token);
    router.refresh();
  }

  async function remove() {
    if (!confirm(`${name} için hesap kaldırılsın mı? Kurum paneline giremez, açık oturumu kapanır.`)) return;
    if (await call(base, "DELETE")) {
      setToken(null);
      router.refresh();
    }
  }

  async function copy(t: string) {
    try {
      await navigator.clipboard.writeText(url(t));
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      prompt("Bağlantıyı kopyalayın:", url(t));
    }
  }

  function whatsapp(t: string) {
    const text = `Merhaba ${name}, DersTakip'e giriş için şifrenizi bu bağlantıdan belirleyin (7 gün geçerli, kimseyle paylaşmayın):\n${url(t)}`;
    window.open(`https://wa.me/?text=${encodeURIComponent(text)}`, "_blank", "noopener");
  }

  const err = error && <span className="text-sm text-red-700">{error}</span>;

  if (!account) {
    return asking ? (
      <form className="flex flex-wrap items-center gap-2" onSubmit={(e) => { e.preventDefault(); void open(); }}>
        <input className="input w-56 py-1" type="email" required autoFocus placeholder="E-posta" aria-label={`${name} için e-posta`}
          value={email} onChange={(e) => setEmail(e.target.value)} />
        <button className="btn-primary py-1" disabled={busy || !email.trim()}>Hesap aç</button>
        <button type="button" className="btn py-1 text-lead" onClick={() => { setAsking(false); setError(""); }}>Vazgeç</button>
        {err}
      </form>
    ) : (
      <div className="flex flex-wrap items-center gap-2">
        <button className="btn-secondary whitespace-nowrap py-1" onClick={() => setAsking(true)}>Hesap aç</button>
        {legacyLink && (
          <>
            <span className="text-[12.5px] text-amber-700">Eski giriş linki açık; hesap açılınca kapanır.</span>
            <button className="link-danger px-1" disabled={busy}
              onClick={async () => confirm(`${name} için eski giriş linki kaldırılsın mı? Açık oturumu da kapanır.`) && (await call(`/api/org/teachers/${teacherId}/link`, "DELETE")) && router.refresh()}>
              Linki kaldır
            </button>
          </>
        )}
        {err}
      </div>
    );
  }

  return (
    <div className="space-y-1.5">
      <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
        <span className="break-all">{account.email}</span>
        <span className={`text-[12.5px] ${account.status === "active" ? "text-emerald-700" : "text-amber-700"}`}>
          {account.status === "active" ? "Hesabı açık" : "Davet bekliyor"}
        </span>
      </div>
      {token ? (
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-[12.5px] text-lead">Davet bağlantısı:</span>
          <button className="btn-secondary py-1" onClick={() => copy(token)}>{copied ? "Kopyalandı" : "Kopyala"}</button>
          <button className="btn-secondary py-1" onClick={() => whatsapp(token)}>WhatsApp</button>
        </div>
      ) : (
        notice && <p className="text-[12.5px] text-lead">{notice}</p>
      )}
      <div className="flex flex-wrap items-center gap-2">
        {!token && (
          <button className="btn-secondary py-1" disabled={busy}
            onClick={() => (account.status === "invited" || confirm(`${name} için şifre sıfırlama bağlantısı oluşturulsun mu? Bağlantıyla yeni şifre belirleyince eski şifre ve açık oturumlar kapanır.`)) && renew()}>
            {account.status === "invited" ? "Yeni davet bağlantısı" : "Şifre sıfırlama bağlantısı"}
          </button>
        )}
        <button className="link-danger px-1" disabled={busy} onClick={remove}>Hesabı kaldır</button>
        {account.status === "invited" && account.inviteExpiresAt && !token && (
          <span className="text-[12.5px] text-lead">
            {new Date(account.inviteExpiresAt) < new Date() ? "Davetin süresi doldu" : `Davet ${new Date(account.inviteExpiresAt).toLocaleDateString("tr-TR", { day: "numeric", month: "short" })} tarihine kadar geçerli`}
          </span>
        )}
        {err}
      </div>
    </div>
  );
}
