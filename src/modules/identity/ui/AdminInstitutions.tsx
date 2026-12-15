"use client";

import { useRouter } from "next/navigation";
import { Fragment, useState, type ReactNode } from "react";
import { send as request } from "@/shared/ui/request";

type Member = { role: string; user: { id: string; name: string; email: string } };
type Institution = { id: string; name: string; periodExamPreparation: boolean; memberships: Member[] };

/** renderDetail: seçili kurumun bölümünün sonuna başka modüllerin eklediği içerik (ör. kurum taşıma; sayfa katmanı birleştirir). */
export default function AdminInstitutions({ institutions, renderDetail }: { institutions: Institution[]; renderDetail?: (institution: Institution) => ReactNode }) {
  const router = useRouter();
  const [selected, select] = useState(institutions[0]?.id ?? "");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ text: string; error?: boolean }>();
  const active = institutions.find((i) => i.id === selected) ?? institutions[0];

  async function send(path: string, body: Record<string, unknown>, result: string, method: "POST" | "PATCH" = "POST") {
    setBusy(true);
    setMessage(undefined);
    const r = await request<{ id?: string }>(path, method, body);
    setBusy(false);
    if (!r.ok) {
      setMessage({ text: r.error, error: true });
      return null;
    }
    setMessage({ text: result });
    router.refresh();
    return r.data;
  }

  return (
    <div className="grid gap-6 lg:grid-cols-[17rem_1fr]">
      <aside className="space-y-4">
        <form className="card space-y-2 p-4" method="post" onSubmit={async (e) => {
          e.preventDefault();
          const form = e.currentTarget;
          const data = new FormData(form);
          const result = await send("/api/admin/accounts", {
            name: data.get("name"), email: data.get("email"), password: data.get("password"),
          }, "Hesap açıldı.");
          if (result) form.reset();
        }}>
          <h2 className="card-title">Yeni hesap</h2>
          <label className="label" htmlFor="admin-account-name">Ad soyad</label>
          <input className="input w-full" id="admin-account-name" name="name" autoComplete="name" maxLength={120} required />
          <label className="label" htmlFor="admin-account-email">E-posta</label>
          <input className="input w-full" id="admin-account-email" name="email" type="email" autoComplete="email" maxLength={254} required />
          <label className="label" htmlFor="admin-account-password">Şifre</label>
          <input className="input w-full" id="admin-account-password" name="password" type="password" autoComplete="new-password" minLength={8} required />
          <button className="btn-primary w-full" disabled={busy}>Hesap aç</button>
        </form>
        <form className="card space-y-2 p-4" onSubmit={async (e) => {
          e.preventDefault();
          const form = e.currentTarget;
          const result = await send("/api/admin/institutions", { name: new FormData(form).get("name") }, "Kurum eklendi.");
          if (result?.id) {
            select(result.id);
            form.reset();
          }
        }}>
          <label className="label" htmlFor="institution-name">Yeni kurum</label>
          <input className="input w-full" id="institution-name" name="name" maxLength={120} placeholder="Kurum adı" required />
          <button className="btn-primary w-full" disabled={busy}>Kurum ekle</button>
        </form>
        <nav aria-label="Kurumlar" className="space-y-1">
          {institutions.map((institution) => (
            <button key={institution.id} type="button" onClick={() => { select(institution.id); setMessage(undefined); }}
              aria-current={active?.id === institution.id ? "true" : undefined}
              className={`flex w-full items-center justify-between gap-2 rounded-lg px-3 py-2 text-left text-sm ${active?.id === institution.id ? "bg-ink-soft font-semibold text-ink" : "hover:bg-mist"}`}>
              <span>{institution.name}</span><span className="text-xs tabular-nums">{institution.memberships.length}</span>
            </button>
          ))}
        </nav>
      </aside>
      <section className="card self-start p-4 sm:p-6">
        {message && <p role={message.error ? "alert" : "status"} className={`mb-4 text-sm ${message.error ? "text-red-700" : "text-emerald-700"}`}>{message.text}</p>}
        {active ? (
          // Kurum değişince bölüm baştan kurulur: açık düzenleme kutusu ve yarım kalan form sıfırlanır.
          <Fragment key={active.id}>
            <h2 className="text-xl font-semibold">{active.name}</h2>
            <details className="mt-2">
              <summary className="btn-secondary inline-flex cursor-pointer list-none [&::-webkit-details-marker]:hidden">Kurum adını düzenle</summary>
              <form key={active.name} className="mt-3 flex flex-wrap items-end gap-2" method="post" onSubmit={async (e) => {
                e.preventDefault();
                const form = e.currentTarget;
                const name = new FormData(form).get("name");
                const result = await send(`/api/admin/institutions/${active.id}`, { name }, "Kurum adı güncellendi.", "PATCH");
                if (result) form.closest("details")?.removeAttribute("open");
              }}>
                <label className="label basis-64">Kurum adı<input className="input mt-1 w-full" name="name" defaultValue={active.name} maxLength={120} required /></label>
                <button className="btn-primary" disabled={busy}>Adı kaydet</button>
              </form>
            </details>
            <form key={String(active.periodExamPreparation)} className="mt-4 flex flex-wrap items-center gap-3" onSubmit={(e) => {
              e.preventDefault();
              const periodExamPreparation = new FormData(e.currentTarget).has("periodExamPreparation");
              void send(`/api/admin/institutions/${active.id}`, { periodExamPreparation }, "Dönem denemesi ayarı kaydedildi.", "PATCH");
            }}>
              <label className="flex items-center gap-2 text-sm">
                <input type="checkbox" name="periodExamPreparation" defaultChecked={active.periodExamPreparation} />
                Dönem dersleriyle deneme hazırlama
              </label>
              <button className="btn-secondary" disabled={busy}>Ayarı kaydet</button>
            </form>
            <form className="mt-4 grid gap-2 sm:grid-cols-[1fr_10rem_auto] sm:items-end" onSubmit={async (e) => {
              e.preventDefault();
              const form = e.currentTarget;
              const data = new FormData(form);
              const result = await send(`/api/admin/institutions/${active.id}/members`, { email: data.get("email"), role: data.get("role") }, "Üyelik kaydedildi.");
              if (result) form.reset();
            }}>
              <label className="label">Kullanıcı e-postası<input className="input mt-1 w-full" name="email" type="email" required /></label>
              <label className="label">Rol<select className="input mt-1 w-full" name="role"><option value="MEMBER">Üye</option><option value="OWNER">Kurum yöneticisi</option></select></label>
              <button className="btn-primary" disabled={busy}>Üyeliği kaydet</button>
            </form>
            <ul className="mt-6 divide-y divide-rule border-t border-rule">
              {active.memberships.map(({ role, user }) => (
                <li className="flex flex-wrap items-center justify-between gap-2 py-3 text-sm" key={user.id}>
                  <div><p className="font-medium">{user.name}</p><p className="break-all text-lead">{user.email}</p></div>
                  <span className="ml-auto text-lead">{role === "OWNER" ? "Kurum yöneticisi" : role === "MENTOR" ? "Etüt mesulü" : "Üye"}</span>
                  <button type="button" className="btn-secondary shrink-0" disabled={busy} onClick={() => {
                    if (confirm(`${user.name} bu kurumdan çıkarılsın mı?`)) void send(`/api/admin/institutions/${active.id}/members`, { action: "remove", userId: user.id }, "Üyelik kaldırıldı.");
                  }}>Üyeliği kaldır</button>
                </li>
              ))}
            </ul>
            {!active.memberships.length && <p className="mt-4 text-sm text-lead">Bu kuruma henüz kullanıcı eklenmedi.</p>}
            {renderDetail?.(active)}
          </Fragment>
        ) : <p className="text-sm text-lead">Üyelik yönetimi için önce bir kurum ekleyin.</p>}
      </section>
    </div>
  );
}
