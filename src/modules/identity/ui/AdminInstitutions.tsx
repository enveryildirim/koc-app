"use client";

import { useRouter } from "next/navigation";
import { Fragment, useState, type ReactNode } from "react";
import { send as request } from "@/shared/ui/request";
import {
  ACTIVE_CAPABILITIES, CAPABILITIES, CAPABILITY_LABELS, INSTITUTION_TYPE_LABELS, INSTITUTION_TYPES, capabilityChanges, capabilityDefaults,
  resolveCapabilities, type Capability, type Features, type InstitutionType,
} from "@/modules/identity";

/** passwordElsewhere: şifreyi başka birimin daveti belirledi; o birimin yöneticisi şifreyi biliyor olabilir */
type Member = { role: string; passwordElsewhere: boolean; user: { id: string; name: string; email: string } };
type Group = { id: string; name: string };
type Institution = { id: string; name: string; groupId: string; type: InstitutionType; features: Features; memberships: Member[] };
type Selection = { kind: "group" | "institution"; id: string };

const typeOptions = INSTITUTION_TYPES.map((type) => <option key={type} value={type}>{INSTITUTION_TYPE_LABELS[type]}</option>);
const capabilityNames = (list: Capability[]) => list.map((c) => CAPABILITY_LABELS[c].name).join(", ");

/**
 * Platform yöneticisi: hesaplar, kurumlar (birimlerin çatısı) ve birimler. Birim, kurum panelindeki "kurum" kaydıdır
 * (veri ayrımı birimdedir). Her birim bir kurumun içinde ve bir türle açılır.
 * renderDetail: seçili birimin bölümünün sonuna başka modüllerin eklediği içerik (ör. kurum taşıma; sayfa katmanı birleştirir).
 */
export default function AdminInstitutions({ groups, institutions, renderDetail }: {
  groups: Group[]; institutions: Institution[]; renderDetail?: (institution: Institution) => ReactNode;
}) {
  const router = useRouter();
  const first: Selection | null = groups[0] ? { kind: "group", id: groups[0].id } : null;
  const [selection, setSelection] = useState<Selection | null>(first);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ text: string; error?: boolean }>();
  const [passwordLink, setPasswordLink] = useState<{ email: string; url: string }>();
  const [copied, setCopied] = useState(false);
  const unitsOf = (groupId: string) => institutions.filter((i) => i.groupId === groupId);
  const activeGroup = selection?.kind === "group" ? groups.find((g) => g.id === selection.id) : undefined;
  const activeInstitution = selection?.kind === "institution" ? institutions.find((i) => i.id === selection.id) : undefined;

  function select(next: Selection) {
    setSelection(next);
    setMessage(undefined);
    setPasswordLink(undefined);
  }

  async function send(path: string, body: Record<string, unknown> | undefined, result: string, method: "POST" | "PATCH" | "DELETE" = "POST") {
    setBusy(true);
    setMessage(undefined);
    setPasswordLink(undefined);
    const r = await request<{ id?: string; owners?: number; token?: string }>(path, method, body);
    setBusy(false);
    if (!r.ok) {
      setMessage({ text: r.error, error: true });
      return null;
    }
    setMessage({ text: result });
    router.refresh();
    return r.data;
  }

  async function issuePasswordLink(email: string) {
    const r = await send("/api/admin/accounts/password-link", { email }, "Şifre bağlantısı hazır.");
    if (!r?.token) return false;
    setCopied(false);
    setPasswordLink({ email, url: `${window.location.origin}/davet/${r.token}` });
    return true;
  }

  async function copyPasswordLink(url: string) {
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
    } catch {
      prompt("Bağlantıyı kopyalayın:", url);
    }
  }

  const navButton = (target: Selection, label: ReactNode, count: number, nested = false) => {
    const current = selection?.kind === target.kind && selection.id === target.id;
    return (
      <button key={`${target.kind}:${target.id}`} type="button" onClick={() => select(target)} aria-current={current ? "true" : undefined}
        className={`flex w-full items-center justify-between gap-2 rounded-lg py-2 pr-3 text-left text-sm ${nested ? "pl-6" : "pl-3"} ${current ? "bg-ink-soft font-semibold text-ink" : "hover:bg-mist"}`}>
        <span className="min-w-0">{label}</span><span className="text-xs tabular-nums">{count}</span>
      </button>
    );
  };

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
          if (await issuePasswordLink(String(new FormData(form).get("email") ?? ""))) form.reset();
        }}>
          <h2 className="card-title">Şifre bağlantısı</h2>
          <label className="label" htmlFor="admin-password-email">Hesabın e-postası</label>
          <input className="input w-full" id="admin-password-email" name="email" type="email" maxLength={254} required />
          <p className="text-xs text-lead">Kişi bu bağlantıyla yeni şifresini kendisi belirler.</p>
          <button className="btn-primary w-full" disabled={busy}>Bağlantı oluştur</button>
        </form>
        <form className="card space-y-2 p-4" onSubmit={async (e) => {
          e.preventDefault();
          const form = e.currentTarget;
          const result = await send("/api/admin/institution-groups", { name: new FormData(form).get("name") }, "Kurum açıldı. Şimdi birimlerini ekleyin.");
          if (result?.id) {
            setSelection({ kind: "group", id: result.id });
            form.reset();
          }
        }}>
          <label className="label" htmlFor="group-name">Yeni kurum</label>
          <input className="input w-full" id="group-name" name="name" maxLength={120} placeholder="Kurum adı (ör. Örnek Kurum)" required />
          <button className="btn-primary w-full" disabled={busy}>Kurum aç</button>
        </form>
        <nav aria-label="Kurumlar ve birimler" className="space-y-1">
          {groups.map((group) => (
            <Fragment key={group.id}>
              {navButton({ kind: "group", id: group.id }, group.name, unitsOf(group.id).length)}
              {unitsOf(group.id).map((unit) => navButton({ kind: "institution", id: unit.id }, (
                <>{unit.name}<span className="block text-xs font-normal text-lead">{INSTITUTION_TYPE_LABELS[unit.type]}</span></>
              ), unit.memberships.length, true))}
            </Fragment>
          ))}
        </nav>
      </aside>
      <section className="card self-start p-4 sm:p-6">
        {message && <p role={message.error ? "alert" : "status"} className={`mb-4 text-sm ${message.error ? "text-red-700" : "text-emerald-700"}`}>{message.text}</p>}
        {passwordLink && (
          <div className="mb-4 space-y-2 rounded-lg bg-mist p-3 text-sm">
            <p><b className="break-all">{passwordLink.email}</b> için tek kullanımlık bağlantı, 7 gün geçerli. Yalnızca hesabın sahibine gönderin; bir daha gösterilmez.</p>
            <p className="break-all text-lead">{passwordLink.url}</p>
            <button type="button" className="btn-secondary" onClick={() => void copyPasswordLink(passwordLink.url)}>{copied ? "Kopyalandı" : "Kopyala"}</button>
          </div>
        )}
        {activeGroup ? (
          <GroupDetail key={activeGroup.id} group={activeGroup} units={unitsOf(activeGroup.id)} busy={busy} send={send} select={select} />
        ) : activeInstitution ? (
          // Birim değişince bölüm baştan kurulur: açık düzenleme kutusu ve yarım kalan form sıfırlanır.
          <Fragment key={activeInstitution.id}>
            <InstitutionDetail institution={activeInstitution} group={groups.find((g) => g.id === activeInstitution.groupId)}
              busy={busy} send={send} select={select} issuePasswordLink={issuePasswordLink} />
            {renderDetail?.(activeInstitution)}
          </Fragment>
        ) : <p className="text-sm text-lead">Başlamak için bir kurum açın.</p>}
      </section>
    </div>
  );
}

type Send = (path: string, body: Record<string, unknown> | undefined, result: string, method?: "POST" | "PATCH" | "DELETE") => Promise<{ id?: string; owners?: number } | null>;

function GroupDetail({ group, units, busy, send, select }: {
  group: Group; units: Institution[]; busy: boolean; send: Send; select: (s: Selection) => void;
}) {
  return (
    <>
      <p className="text-xs font-semibold text-lead">Kurum</p>
      <h2 className="text-xl font-semibold">{group.name}</h2>
      <div className="mt-2 flex flex-wrap items-start gap-2">
        <details>
          <summary className="btn-secondary inline-flex cursor-pointer list-none [&::-webkit-details-marker]:hidden">Kurum adını düzenle</summary>
          <form key={group.name} className="mt-3 flex flex-wrap items-end gap-2" onSubmit={async (e) => {
            e.preventDefault();
            const form = e.currentTarget;
            const result = await send(`/api/admin/institution-groups/${group.id}`, { name: new FormData(form).get("name") }, "Kurum adı güncellendi.", "PATCH");
            if (result) form.closest("details")?.removeAttribute("open");
          }}>
            <label className="label basis-64">Kurum adı<input className="input mt-1 w-full" name="name" defaultValue={group.name} maxLength={120} required /></label>
            <button className="btn-primary" disabled={busy}>Adı kaydet</button>
          </form>
        </details>
        {!units.length && (
          <button type="button" className="btn-secondary" disabled={busy} onClick={() => {
            if (confirm(`${group.name} kurumu silinsin mi? Birimi olmadığı için hiçbir veri silinmez.`)) void send(`/api/admin/institution-groups/${group.id}`, undefined, "Kurum silindi.", "DELETE");
          }}>Kurumu sil</button>
        )}
      </div>

      <h3 className="mt-6 text-sm font-semibold">Birimler</h3>
      {units.length ? (
        <ul className="mt-2 divide-y divide-rule border-y border-rule">
          {units.map((unit) => (
            <li key={unit.id}>
              <button type="button" onClick={() => select({ kind: "institution", id: unit.id })} className="flex w-full flex-wrap items-center gap-x-3 gap-y-1 py-3 text-left text-sm hover:bg-mist">
                <span className="font-medium">{unit.name}</span>
                <span className="text-lead">{INSTITUTION_TYPE_LABELS[unit.type]}</span>
                <span className="ml-auto text-lead tabular-nums">{unit.memberships.length} üye</span>
              </button>
            </li>
          ))}
        </ul>
      ) : <p className="mt-2 text-sm text-lead">Bu kurumun henüz birimi yok. Aşağıdan ilk birimini açın.</p>}

      <form className="mt-6 grid gap-2 sm:grid-cols-[1fr_12rem_auto] sm:items-end" onSubmit={async (e) => {
        e.preventDefault();
        const form = e.currentTarget;
        const data = new FormData(form);
        const result = await send(`/api/admin/institution-groups/${group.id}/institutions`, { name: data.get("name"), type: data.get("type") }, "Birim açıldı.");
        if (result?.id) {
          form.reset();
          select({ kind: "institution", id: result.id });
        }
      }}>
        <label className="label">Yeni birim adı<input className="input mt-1 w-full" name="name" maxLength={120} placeholder={`ör. ${group.name} Lise`} required /></label>
        <label className="label">Tür<select className="input mt-1 w-full" name="type" required defaultValue=""><option value="" disabled>Seçin</option>{typeOptions}</select></label>
        <button className="btn-primary" disabled={busy}>Birim aç</button>
      </form>
      <p className="mt-2 text-xs text-lead">Kurumun diğer birimlerindeki yöneticiler yeni birime de yönetici olarak eklenir. Öğrenci ve öğretmenler her birimde ayrı kaydedilir.</p>
    </>
  );
}

function InstitutionDetail({ institution, group, busy, send, select, issuePasswordLink }: {
  institution: Institution; group?: Group; busy: boolean; send: Send; select: (s: Selection) => void; issuePasswordLink: (email: string) => Promise<boolean>;
}) {
  const base = `/api/admin/institutions/${institution.id}`;
  const [nextType, setNextType] = useState<InstitutionType>(institution.type);
  const changes = nextType !== institution.type ? capabilityChanges(institution.type, nextType, institution.features) : null;
  const defaults = capabilityDefaults(institution.type);
  const capabilities = resolveCapabilities(institution.type, institution.features);
  const listed = CAPABILITIES.filter((c) => defaults[c] !== "none");

  return (
    <>
      <p className="text-xs font-semibold text-lead">
        {group && <button type="button" className="underline-offset-2 hover:underline" onClick={() => select({ kind: "group", id: group.id })}>{group.name}</button>}
        {" › "}{INSTITUTION_TYPE_LABELS[institution.type]}
      </p>
      <h2 className="text-xl font-semibold">{institution.name}</h2>
      <details className="mt-2">
        <summary className="btn-secondary inline-flex cursor-pointer list-none [&::-webkit-details-marker]:hidden">Adını düzenle</summary>
        <form key={institution.name} className="mt-3 flex flex-wrap items-end gap-2" method="post" onSubmit={async (e) => {
          e.preventDefault();
          const form = e.currentTarget;
          const result = await send(base, { name: new FormData(form).get("name") }, "Ad güncellendi.", "PATCH");
          if (result) form.closest("details")?.removeAttribute("open");
        }}>
          <label className="label basis-64">Ad<input className="input mt-1 w-full" name="name" defaultValue={institution.name} maxLength={120} required /></label>
          <button className="btn-primary" disabled={busy}>Adı kaydet</button>
        </form>
      </details>

      <form className="mt-6" onSubmit={(e) => {
        e.preventDefault();
        if (!changes) return;
        void send(base, { type: nextType }, "Birimin türü değişti.", "PATCH");
      }}>
        <h3 className="text-sm font-semibold">Birim türü</h3>
        <div className="mt-2 flex flex-wrap items-end gap-2">
          <select className="input w-48" aria-label="Birim türü" value={nextType} onChange={(e) => setNextType(e.target.value as InstitutionType)}>{typeOptions}</select>
          {changes && <button className="btn-primary" disabled={busy}>Türü değiştir</button>}
        </div>
        {changes && (
          <div className="mt-2 space-y-1 text-sm">
            {changes.enabled.length > 0 && <p><b>Açılacak:</b> {capabilityNames(changes.enabled)}</p>}
            {changes.disabled.length > 0 && <p><b>Kapanacak:</b> {capabilityNames(changes.disabled)}</p>}
            {!changes.enabled.length && !changes.disabled.length && <p>Açık özellikler aynı kalır.</p>}
            <p className="text-lead">Hiçbir kayıt silinmez ya da taşınmaz; tür geri alınınca ekranlar ilk hâline döner.</p>
          </div>
        )}
      </form>

      {listed.length > 0 && (
        <form key={JSON.stringify(institution.features) + institution.type} className="mt-6" onSubmit={(e) => {
          e.preventDefault();
          const data = new FormData(e.currentTarget);
          const features = Object.fromEntries(listed.map((c) => [c, data.has(c)]));
          void send(base, { features }, "Yetenek ayarı kaydedildi.", "PATCH");
        }}>
          <h3 className="text-sm font-semibold">Yetenekler</h3>
          <ul className="mt-2 divide-y divide-rule border-y border-rule">
            {listed.map((c) => (
              <li key={c}>
                <label className="flex items-start gap-3 py-2 text-sm">
                  <input type="checkbox" name={c} defaultChecked={capabilities[c]} className="mt-1" />
                  <span className="min-w-0 flex-1">
                    <span className="font-medium">{CAPABILITY_LABELS[c].name}</span>
                    {!ACTIVE_CAPABILITIES.includes(c) && <span className="ml-2 text-xs text-lead">henüz ekranı etkilemiyor</span>}
                    <span className="block text-lead">{CAPABILITY_LABELS[c].description}</span>
                  </span>
                  <span className="shrink-0 text-xs text-lead">varsayılan: {defaults[c] === "on" ? "açık" : "kapalı"}</span>
                </label>
              </li>
            ))}
          </ul>
          <button className="btn-secondary mt-3" disabled={busy}>Yetenekleri kaydet</button>
        </form>
      )}

      <h3 className="mt-6 text-sm font-semibold">Üyelikler</h3>
      <form className="mt-2 grid gap-2 sm:grid-cols-[1fr_10rem_auto] sm:items-end" onSubmit={async (e) => {
        e.preventDefault();
        const form = e.currentTarget;
        const data = new FormData(form);
        const result = await send(`${base}/members`, { email: data.get("email"), role: data.get("role") }, "Üyelik kaydedildi.");
        if (result) form.reset();
      }}>
        <label className="label">Kullanıcı e-postası<input className="input mt-1 w-full" name="email" type="email" required /></label>
        <label className="label">Rol<select className="input mt-1 w-full" name="role"><option value="MEMBER">Üye</option><option value="OWNER">Kurum yöneticisi</option></select></label>
        <button className="btn-primary" disabled={busy}>Üyeliği kaydet</button>
      </form>
      <ul className="mt-4 divide-y divide-rule border-t border-rule">
        {institution.memberships.map(({ role, passwordElsewhere, user }) => (
          <li className="flex flex-wrap items-center justify-between gap-2 py-3 text-sm" key={user.id}>
            <div><p className="font-medium">{user.name}</p><p className="break-all text-lead">{user.email}</p>
              {passwordElsewhere && <p className="text-amber-700">Şifresi başka bir birimde belirlenmiş; şifre bağlantısı gönderin.</p>}
            </div>
            <span className="ml-auto text-lead">{role === "OWNER" ? "Kurum yöneticisi" : role === "MENTOR" ? "Etüt mesulü" : "Üye"}</span>
            <button type="button" className="btn-secondary shrink-0" disabled={busy} onClick={() => void issuePasswordLink(user.email)}>Şifre bağlantısı</button>
            <button type="button" className="btn-secondary shrink-0" disabled={busy} onClick={() => {
              if (confirm(`${user.name} bu birimden çıkarılsın mı?`)) void send(`${base}/members`, { action: "remove", userId: user.id }, "Üyelik kaldırıldı.");
            }}>Üyeliği kaldır</button>
          </li>
        ))}
      </ul>
      {!institution.memberships.length && <p className="mt-4 text-sm text-lead">Bu birime henüz kullanıcı eklenmedi.</p>}
    </>
  );
}
