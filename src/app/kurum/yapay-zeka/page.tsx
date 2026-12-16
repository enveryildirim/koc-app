import { revalidatePath } from "next/cache";
import { ArrowUpRight, ChevronDown, PlugZap } from "lucide-react";
import { mcpAddress } from "@/mcp/endpoint";
import { accountOwnerOrThrow, institutionName, institutionProfile, isAccountOwner, listMcpGrants, requireOwner, revokeMcpGrant } from "@/modules/identity/server";
import { INSTITUTION_TYPE_LABELS } from "@/modules/identity";
import { listLevels, listSubjects } from "@/modules/catalog/server";
import { fmtDateTime } from "@/shared/date";
import { mcpConnection, MCP_SETTINGS_PATH } from "@/shared/mcp";
import { PageHeader } from "@/shared/ui/kurum";
import CopyButton from "@/shared/ui/CopyButton";
import { clientGuides, setupPrompt } from "./setup";

async function disconnect(form: FormData) {
  "use server";
  const ownerId = await accountOwnerOrThrow();
  const id = form.get("id");
  if (typeof id !== "string") return;
  await revokeMcpGrant(ownerId, id);
  revalidatePath(MCP_SETTINGS_PATH);
}

export default async function Page() {
  const ownerId = await requireOwner();
  const [endpoint, canManage, profile, name] = await Promise.all([mcpAddress(), isAccountOwner(), institutionProfile(ownerId), institutionName(ownerId)]);
  const grants = canManage ? await listMcpGrants(ownerId) : [];
  // Kapsamdaki ders ve düzeylerin adları (silinmiş kimlik listede görünmez)
  const [subjects, levels] = grants.some((g) => g.scope.subjectIds || g.scope.levelIds)
    ? await Promise.all([listSubjects(ownerId), listLevels(ownerId)])
    : [[], []];
  const names = new Map([...subjects, ...levels].map((x) => [x.id, x.name]));
  const scopeText = (ids: string[] | null, all: string) => (ids ? ids.map((id) => names.get(id)).filter(Boolean).join(", ") || "hiçbiri" : all);
  const unit = { name, group: profile.group.name, type: INSTITUTION_TYPE_LABELS[profile.type] };
  const resource = endpoint?.resource;
  const prompt = resource && setupPrompt(resource, unit);

  return (
    <div className="max-w-4xl">
      <PageHeader title="Yapay zekâ bağlantısı" sub={`${unit.group} › ${unit.name} · ${unit.type}`} />
      <p className="mb-5 max-w-2xl text-sm leading-relaxed text-lead">
        Buradan kurulan bağlantı yalnızca <strong className="font-semibold text-graphite">{unit.name}</strong> biriminin soru havuzuna erişir. Başka bir birim için o birime geçip ayrı bağlantı kurun.
      </p>
      <div className="space-y-7">
        {prompt && resource ? (
          <>
            <section aria-labelledby="mcp-prompt" className="overflow-hidden rounded-xl border border-rule border-s-4 border-s-ink bg-ink-soft/60">
              <div className="flex flex-wrap items-start gap-4 px-4 pt-5 sm:px-6">
                <div className="grid size-10 shrink-0 place-items-center rounded-lg bg-surface text-ink">
                  <PlugZap className="size-5" aria-hidden="true" />
                </div>
                <div className="min-w-0 flex-1 basis-48">
                  <h2 id="mcp-prompt" className="text-xl font-semibold sm:text-2xl">Kurulumu yapay zekâya bırakın</h2>
                  <p className="mt-1 max-w-xl text-sm leading-relaxed text-lead">Promptu kopyalayıp kullandığınız yapay zekâya yapıştırın. İstemci bağlantıyı kurar ya da sizi ayar ekranına yönlendirir.</p>
                </div>
                <CopyButton value={prompt} label="Promptu kopyala" primary />
              </div>
              <div className="mx-4 mt-4 rounded-lg border border-rule bg-surface px-3 sm:mx-6 sm:px-4">
                <details className="group">
                  <summary className="flex cursor-pointer list-none items-center justify-between gap-3 py-3 text-sm font-semibold [&::-webkit-details-marker]:hidden">
                    Promptu göster
                    <ChevronDown className="size-4 shrink-0 text-lead group-open:rotate-180" aria-hidden="true" />
                  </summary>
                  <pre className="pb-4 font-sans text-sm leading-relaxed whitespace-pre-wrap [overflow-wrap:anywhere]">{prompt}</pre>
                </details>
              </div>
              <p className="px-4 py-4 text-[13px] leading-relaxed text-lead sm:px-6">Bağlantıya Ders Takip ekranında kurum yöneticisi izin verir. Yapay zekânın eklediği sorular onayınızı bekler.</p>
            </section>

            <section aria-labelledby="mcp-clients">
              <h2 id="mcp-clients" className="mb-2 text-lg font-semibold">Aracınıza göre kurulum</h2>
              <div className="mb-3 flex flex-wrap items-center gap-x-3 gap-y-2 rounded-lg bg-mist/55 px-3 py-2">
                <span className="text-sm font-semibold">MCP adresi</span>
                <code className="min-w-0 flex-1 basis-40 font-mono text-xs [overflow-wrap:anywhere]">{resource}</code>
                <CopyButton value={resource} label="Adresi kopyala" />
              </div>
              {resource.startsWith("http://") && <p className="mb-3 text-sm text-lead">Claude, ChatGPT ve Gemini web için dışarıdan erişilebilen bir HTTPS adresi gerekir.</p>}
              <div className="divide-y divide-rule rounded-lg border border-rule bg-surface">
                {clientGuides(resource, unit).map((guide) => (
                  <details key={guide.name} className="group px-3 sm:px-4">
                    <summary className="flex min-h-12 cursor-pointer list-none flex-wrap items-center gap-x-3 gap-y-0 py-2 text-sm [&::-webkit-details-marker]:hidden">
                      <span className="font-semibold">{guide.name}</span>
                      <span className="text-[13px] text-lead">{guide.surface}</span>
                      <ChevronDown className="ms-auto size-4 shrink-0 text-lead group-open:rotate-180" aria-hidden="true" />
                    </summary>
                    <div className="space-y-3 pb-4">
                      <ol className="ml-5 list-decimal space-y-1.5 pr-2 text-sm leading-relaxed text-lead">
                        {guide.steps.map((step) => <li key={step}>{step}</li>)}
                      </ol>
                      {guide.code && (
                        <div className="flex flex-wrap items-start justify-between gap-2 rounded-md bg-mist/55 p-2.5">
                          <pre className="min-w-0 flex-1 basis-56 overflow-x-auto py-1 font-mono text-xs">{guide.code}</pre>
                          <CopyButton value={guide.code} label="Ayarı kopyala" />
                        </div>
                      )}
                      <div className="flex flex-wrap gap-x-5 gap-y-2 text-xs font-semibold text-ink">
                        <a className="inline-flex items-center gap-1 hover:underline" href={guide.docs} target="_blank" rel="noreferrer">Resmî kurulum kılavuzu <ArrowUpRight className="size-3" aria-hidden="true" /></a>
                        {guide.cliDocs && <a className="inline-flex items-center gap-1 hover:underline" href={guide.cliDocs} target="_blank" rel="noreferrer">Gemini CLI kılavuzu <ArrowUpRight className="size-3" aria-hidden="true" /></a>}
                      </div>
                    </div>
                  </details>
                ))}
              </div>
            </section>
          </>
        ) : <p className="text-sm text-lead">MCP bağlantısını açmak için uygulamanın HTTPS adresini yapılandırın.</p>}

        {canManage && (
          <section aria-labelledby="mcp-access">
            <h2 id="mcp-access" className="mb-2 text-lg font-semibold">Bağlantıları yönet</h2>
            {grants.length ? (
              <ul className="card mb-3 divide-y divide-rule">
                {grants.map((grant) => (
                  <li key={grant.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 px-3 py-2 text-sm">
                    <span className="font-semibold [overflow-wrap:anywhere]">{grant.client.name}</span>
                    <span className="text-xs text-lead [overflow-wrap:anywhere]">{new URL(grant.redirectUri).host}</span>
                    <span className="text-xs text-lead">{grant.lastUsedAt ? `Son kullanım ${fmtDateTime(grant.lastUsedAt)}` : "Henüz kullanılmadı"}</span>
                    <span className="basis-full text-xs text-lead [overflow-wrap:anywhere]">
                      Onaylayan <span className="font-semibold text-graphite">{grant.approvedBy.name}</span> ({grant.approvedBy.email})
                      {" · "}{grant.scope.access === "read" ? "Yalnızca okuma" : "Okuma ve onaya soru gönderme"}
                      {" · "}Dersler: {scopeText(grant.scope.subjectIds, "tümü")}
                      {" · "}Düzeyler: {scopeText(grant.scope.levelIds, "tümü")}
                    </span>
                    <form action={disconnect} className="ms-auto">
                      <input type="hidden" name="id" value={grant.id} />
                      <button className="link-danger">Bağlantıyı kaldır</button>
                    </form>
                  </li>
                ))}
              </ul>
            ) : <p className="mb-3 text-sm text-lead">Bu birime henüz bağlanan bir araç yok.</p>}
          </section>
        )}

        <details className="border-t border-rule pb-2">
          <summary className="cursor-pointer py-2 text-sm font-semibold">Teknik bilgiler</summary>
          <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-4 gap-y-1.5 pb-2 text-sm">
            <dt className="text-lead">Bağlantı adı</dt><dd>{mcpConnection(unit.name).name}</dd>
            <dt className="text-lead">Taşıma</dt><dd>Streamable HTTP</dd>
            <dt className="text-lead">Kimlik doğrulama</dt><dd>OAuth 2.1 (DCR ve PKCE S256)</dd>
            <dt className="text-lead">Görseller</dt><dd>Base64</dd>
          </dl>
        </details>
      </div>
    </div>
  );
}
