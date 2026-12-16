import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { mcpAddress } from "@/mcp/endpoint";
import { approveMcpAuthorization, getSession, readMcpAuthorization } from "@/modules/identity/server";
import { INSTITUTION_TYPE_LABELS } from "@/modules/identity";
import { MCP_CONSENT_PATH, MCP_NAME } from "@/shared/mcp";
import Logo from "@/shared/ui/Logo";
import { Plug } from "lucide-react";

export const metadata: Metadata = { title: "Bağlantı izni", robots: { index: false, follow: false }, referrer: "no-referrer" };

function Notice({ children }: { children: React.ReactNode }) {
  return (
    <main className="mx-auto max-w-lg px-4 py-12">
      <div className="card space-y-4 p-6 sm:p-8">
        <Logo />
        {children}
      </div>
    </main>
  );
}

export default async function Page({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const endpoint = await mcpAddress();
  if (!endpoint) return <Notice>MCP bağlantısı için uygulamanın HTTPS adresi yapılandırılmalı.</Notice>;
  const { issuer, resource } = endpoint;
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(await searchParams)) {
    if (Array.isArray(value)) return <Notice>Bağlantı isteği geçersiz. Kurulumu yapay zekâ aracınızdan tekrar başlatın.</Notice>;
    if (value !== undefined) params.set(key, value);
  }
  const auth = await readMcpAuthorization(params, resource);
  if (!auth) return <Notice>Bağlantı isteği geçersiz. Kurulumu yapay zekâ aracınızdan tekrar başlatın.</Notice>;

  const session = await getSession();
  if (!session) redirect(`/giris?${new URLSearchParams({ mcp: `${MCP_CONSENT_PATH}?${params}` })}`);
  const account = session.account;
  // Bağlantı tek birime bağlanır: kişinin yöneticisi olduğu birimlerden biri seçilir, aktif birim önden gelir.
  const units = account ? session.institutions.filter((unit) => unit.role === "OWNER") : [];
  if (!account || !units.length) {
    return <Notice>Bağlantıyı onaylamak için kurum yöneticisi hesabınızla giriş yapıp kurulumu tekrar başlatın.</Notice>;
  }
  const preselected = units.find((unit) => unit.id === session.active?.id) ?? units[0];

  const userId = account.id;
  const request = auth;
  const consentExpiresAt = Date.now() + 10 * 60_000;
  async function finish(form: FormData) {
    "use server";
    const current = await getSession();
    const endpoint = await mcpAddress();
    const target = new URL(request.redirectUri);
    for (const key of ["code", "error", "state", "iss"]) target.searchParams.delete(key);
    if (request.state !== null) target.searchParams.set("state", request.state);
    target.searchParams.set("iss", issuer);
    const unitId = form.get("unit");
    // Seçim formdan gelir: güncel oturumda o birimin yöneticisi olunduğu yeniden doğrulanır (approve da üyeliği denetler).
    const unit = typeof unitId === "string" ? current?.institutions.find((u) => u.id === unitId && u.role === "OWNER") : undefined;
    if (form.get("decision") !== "allow" || Date.now() > consentExpiresAt || current?.account?.id !== userId ||
      !unit || endpoint?.resource !== request.resource) {
      target.searchParams.set("error", "access_denied");
    } else {
      const code = await approveMcpAuthorization(request, userId, unit.id);
      if (code) target.searchParams.set("code", code);
      else target.searchParams.set("error", "access_denied");
    }
    redirect(target.toString());
  }

  const groups = units.reduce<{ id: string; name: string; units: typeof units }[]>((list, unit) => {
    const group = list.find((g) => g.id === unit.group.id);
    if (group) group.units.push(unit);
    else list.push({ id: unit.group.id, name: unit.group.name, units: [unit] });
    return list;
  }, []);

  return (
    <Notice>
      <Plug aria-hidden="true" className="size-7 text-ink" />
      <h1 className="text-2xl font-semibold">Bağlantı izni</h1>
      <p className="text-sm text-lead">
        <bdi className="font-semibold text-graphite">{request.clientName}</bdi>, {MCP_NAME} üzerinden bir birimin soru havuzuna erişmek istiyor.
      </p>
      <p className="text-sm text-lead">Bağlantı adresi <bdi className="font-mono text-graphite [overflow-wrap:anywhere]">{new URL(request.redirectUri).origin}</bdi></p>
      <form action={finish} className="space-y-4">
        {units.length === 1 ? (
          <p className="rounded-lg bg-mist/55 px-3 py-2 text-sm">
            <input type="hidden" name="unit" value={preselected.id} />
            <span className="text-lead">{preselected.group.name} › </span>
            <strong className="font-semibold">{preselected.name}</strong>
            <span className="text-lead"> · {INSTITUTION_TYPE_LABELS[preselected.type]}</span>
          </p>
        ) : (
          <fieldset className="space-y-2">
            <legend className="mb-1.5 text-sm font-semibold">Hangi birim?</legend>
            {groups.map((group) => (
              <div key={group.id} role="group" aria-label={group.name} className="space-y-1">
                <p className="text-[12px] font-semibold text-lead">{group.name}</p>
                {group.units.map((unit) => (
                  <label key={unit.id} className="flex cursor-pointer items-start gap-2.5 rounded-lg border border-rule px-3 py-2 text-sm has-[:checked]:border-ink has-[:checked]:bg-ink-soft/50">
                    <input type="radio" name="unit" value={unit.id} defaultChecked={unit.id === preselected.id} required className="mt-0.5" />
                    <span className="min-w-0">
                      <span className="block font-semibold">{unit.name}</span>
                      <span className="block text-[12.5px] text-lead">{INSTITUTION_TYPE_LABELS[unit.type]}</span>
                    </span>
                  </label>
                ))}
              </div>
            ))}
          </fieldset>
        )}
        <p className="text-sm text-lead">Bu bağlantı yalnızca seçilen birimin soru ve müfredatını okuyabilir, onaya soru gönderebilir ve soruların eksik alanlarını doldurabilir. Başka birimlere erişemez.</p>
        <div className="flex flex-wrap justify-end gap-2 border-t border-rule pt-4">
          <button name="decision" value="deny" formNoValidate className="btn-secondary">Vazgeç</button>
          <button name="decision" value="allow" className="btn-primary">Bağlantıya izin ver</button>
        </div>
      </form>
    </Notice>
  );
}
