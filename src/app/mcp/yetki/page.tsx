import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { mcpAddress } from "@/mcp/endpoint";
import { approveMcpAuthorization, getSession, readMcpAuthorization } from "@/modules/identity/server";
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
  const institution = session.active;
  if (!account || institution?.role !== "OWNER") {
    return <Notice>Bağlantıyı onaylamak için kurum yöneticisi hesabınızla giriş yapıp kurulumu tekrar başlatın.</Notice>;
  }

  const userId = account.id;
  const ownerId = institution.id;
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
    if (form.get("decision") !== "allow" || Date.now() > consentExpiresAt || current?.account?.id !== userId ||
      current.active?.id !== ownerId || current.active.role !== "OWNER" || endpoint?.resource !== request.resource) {
      target.searchParams.set("error", "access_denied");
    } else {
      const code = await approveMcpAuthorization(request, userId, ownerId);
      if (code) target.searchParams.set("code", code);
      else target.searchParams.set("error", "access_denied");
    }
    redirect(target.toString());
  }

  return (
    <Notice>
      <Plug aria-hidden="true" className="size-7 text-ink" />
      <h1 className="text-2xl font-semibold">Bağlantı izni</h1>
      <p className="text-sm text-lead">
        <bdi className="font-semibold text-graphite">{request.clientName}</bdi>, {MCP_NAME} üzerinden <strong className="text-graphite">{institution.name}</strong> kurumunun soru havuzuna erişmek istiyor.
      </p>
      <p className="text-sm text-lead">Bağlantı adresi <bdi className="font-mono text-graphite [overflow-wrap:anywhere]">{new URL(request.redirectUri).origin}</bdi></p>
      <p className="text-sm text-lead">Bu bağlantı soru ve müfredatı okuyabilir, onaya soru gönderebilir ve soruların eksik alanlarını doldurabilir.</p>
      <form action={finish} className="flex flex-wrap justify-end gap-2 border-t border-rule pt-4">
        <button name="decision" value="deny" className="btn-secondary">Vazgeç</button>
        <button name="decision" value="allow" className="btn-primary">Bağlantıya izin ver</button>
      </form>
    </Notice>
  );
}
