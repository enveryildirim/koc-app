"use client";
import { useState } from "react";
import { send } from "@/shared/ui/request";

/** Davet bağlantısıyla şifre belirleme. Başarılıysa oturum açılır ve kurum paneline gidilir (tam sayfa yükleme). */
export default function InviteForm({ token, email, reset }: { token: string; email: string; reset: boolean }) {
  const [password, setPassword] = useState("");
  const [again, setAgain] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (password !== again) return setError("İki şifre aynı değil.");
    setBusy(true);
    setError("");
    const r = await send<{ redirectTo?: string }>("/api/auth/invite", "POST", { token, password });
    if (!r.ok) {
      setBusy(false);
      return setError(r.error);
    }
    window.location.assign(r.data.redirectTo ?? "/kurum");
  }

  return (
    <form className="mt-6 space-y-4" onSubmit={submit}>
      {/* Parola yöneticileri şifreyi doğru hesaba kaydetsin */}
      <input type="email" autoComplete="username" value={email} readOnly hidden />
      <div>
        <label className="label" htmlFor="invite-password">{reset ? "Yeni şifre" : "Şifre"}</label>
        <input id="invite-password" className="input" type="password" autoComplete="new-password" minLength={8} required
          value={password} onChange={(e) => setPassword(e.target.value)} aria-describedby="invite-hint" />
        <p id="invite-hint" className="mt-1 text-[13px] text-lead">En az 8 karakter.</p>
      </div>
      <div>
        <label className="label" htmlFor="invite-again">Şifre (tekrar)</label>
        <input id="invite-again" className="input" type="password" autoComplete="new-password" minLength={8} required
          value={again} onChange={(e) => setAgain(e.target.value)} />
      </div>
      {error && <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>}
      <button className="btn-primary w-full" disabled={busy}>{busy ? "Lütfen bekleyin…" : reset ? "Şifreyi değiştir ve gir" : "Şifreyi belirle ve gir"}</button>
    </form>
  );
}
