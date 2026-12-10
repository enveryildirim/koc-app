"use client";
import { useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { send } from "@/shared/ui/request";
import { MCP_CONSENT_PATH } from "@/shared/mcp";

export default function AuthForm() {
  const router = useRouter();
  const params = useSearchParams();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState(() =>
    params.get("link") === "gecersiz" ? "Giriş linki geçersiz ya da yenilenmiş. Yöneticinizden yeni link isteyin." : "",
  );
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setBusy(true);
    setError("");
    const r = await send<{ redirectTo?: string }>("/api/auth/login", "POST", { email, password });
    setBusy(false);
    if (!r.ok) return setError(r.error);
    const consent = params.get("mcp");
    router.push(consent?.startsWith(`${MCP_CONSENT_PATH}?`) ? consent : r.data.redirectTo ?? "/sorular");
    router.refresh();
  }

  return (
    <div className="mx-auto max-w-md px-4 py-16">
      <div className="card p-8">
        <h1 className="text-2xl font-bold">Giriş yap</h1>
        <form className="mt-6 space-y-4" method="post" onSubmit={submit}>
          <div>
            <label className="label" htmlFor="login-email">E-posta</label>
            <input id="login-email" className="input" type="email" autoComplete="username" value={email} onChange={(e) => setEmail(e.target.value)} required />
          </div>
          <div>
            <label className="label" htmlFor="login-password">Şifre</label>
            <input id="login-password" className="input" type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} required />
          </div>
          {error && <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>}
          <button className="btn-primary w-full" disabled={busy}>
            {busy ? "Lütfen bekleyin…" : "Giriş yap"}
          </button>
        </form>
      </div>
    </div>
  );
}
