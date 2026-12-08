import Link from "next/link";
import type { Session } from "@/modules/identity/server";
import InstitutionSwitcher from "@/modules/identity/ui/InstitutionSwitcher";
import { listGeneralQuestions, listInstitutionQuestions, listPersonalQuestions, listShareRequests } from "../server";
import { answerLabel, parseContent } from "../written";
import BankActions from "./BankActions";
import QuestionView from "./QuestionView";
import { PersonalQuestionForm, PersonalShare, PublishControls } from "./ShareControls";
import QuestionBankTabs, { bankHref, type BankSearch, type BankView } from "./QuestionBankTabs";
import HelpButton from "@/shared/ui/HelpButton";
import { Empty, PageHeader } from "@/shared/ui/kurum";

function Preview({ row, image }: { row: { subject: string; grade: string; type: string; content: string }; image?: string }) {
  return (
    <>
      <div className="mb-2 flex flex-wrap items-baseline gap-x-2 text-sm">
        <h2 className="card-title">{row.subject}</h2>
        {row.grade && <span className="text-xs text-lead">{row.grade}</span>}
      </div>
      <QuestionView type={row.type} content={parseContent(row.content) ?? { stem: "" }} imageSrc={image} />
    </>
  );
}

export default async function SharedQuestionViews({ session, search: sp, view, managed = false }: {
  session: Session; search: BankSearch; view: BankView; managed?: boolean;
}) {
  const page = Math.max(1, Math.min(10000, Number.parseInt(sp.page ?? "", 10) || 1));
  const subject = (sp.subject ?? "").slice(0, 60);
  const grade = (sp.grade ?? "").slice(0, 20);
  const personal = view === "personal" ? await listPersonalQuestions(session, page) : null;
  const institution = view === "org" && session.ownerId ? await listInstitutionQuestions(session, page, subject, grade) : null;
  const general = view === "general" ? await listGeneralQuestions(session, page, subject, grade) : null;
  const review = view === "review" ? await listShareRequests(session, page) : null;
  const result = personal ?? institution ?? general ?? review;
  const filters = institution?.filters ?? general?.filters ?? [];
  const subjects = [...new Set(filters.map((f) => f.subject))].sort((a, b) => a.localeCompare(b, "tr"));
  const grades = [...new Set(filters.map((f) => f.grade).filter(Boolean))].sort((a, b) => a.localeCompare(b, "tr", { numeric: true }));
  const href = (n: number) => bankHref(view, managed, {
    ...(subject ? { subject } : {}),
    ...(grade ? { grade } : {}),
    page: String(n),
  });
  const pageCount = result ? Math.ceil(result.total / result.pageSize) : 0;
  const img = (id: string, general = false) => `/api/questions/${encodeURIComponent(id)}/image${general ? "?view=general" : ""}`;
  return (
    <div className={managed ? undefined : "mx-auto max-w-6xl px-4 py-6 sm:px-6"}>
      {/* Öğretmen bağlantısıyla girenler öğretmen çerçevesinden gelir: dönüş yolu görünür olsun */}
      <PageHeader
        title="Soru havuzu"
        sub={!managed ? session.active?.name : undefined}
        back={session.staff ? { href: "/ogretmen", label: "Bugün" } : undefined}
        // Kurum panelinde yardım kenar çubuğunda; öğretmen bu sayfaya çerçevesiz gelir, yardım başlıkta
        actions={managed ? (view === "personal" || view === "general" ? <BankActions /> : undefined) : <HelpButton variant="icon" shortcut searchHint={false} />}
      />
      <QuestionBankTabs active={view} managed={managed} personal={!!session.account} pending={review?.total} switcher={
        !managed && session.institutions.length > (session.active ? 1 : 0) ? (
          <div className="mb-2 w-full sm:w-52">
            <InstitutionSwitcher institutions={session.institutions} activeId={session.active?.id ?? null} />
          </div>
        ) : undefined
      } />
      {personal && <details className="mb-4">
        <summary className="btn-primary inline-flex cursor-pointer select-none list-none [&::-webkit-details-marker]:hidden">+ Kişisel soru yaz</summary>
        <div className="card mt-3 p-4"><PersonalQuestionForm /></div>
      </details>}
      {(institution || general) && !!filters.length && (
        <form className="mt-4 flex flex-wrap items-end gap-3">
          <input type="hidden" name="view" value={view} />
          <label className="label">Ders
            <select className="input mt-1 block min-w-32" name="subject" defaultValue={subject}><option value="">Tümü</option>
              {subjects.map((value) => <option key={value}>{value}</option>)}
            </select>
          </label>
          <label className="label">Düzey
            <select className="input mt-1 block min-w-32" name="grade" defaultValue={grade}><option value="">Tümü</option>
              {grades.map((value) => <option key={value}>{value}</option>)}
            </select>
          </label>
          <button className="btn-secondary">Süz</button>
        </form>
      )}
      {result && result.total > 0 && <p className="my-4 text-sm tabular-nums text-lead">{result.total} {review ? "istek" : "soru"}</p>}
      <div className="grid items-start gap-4 md:grid-cols-2">
        {personal?.rows.map((q) => {
          const content = parseContent(q.content);
          const scope = !q.sharedItem || q.sharedItem.archivedAt ? "Kişisel" : q.sharedItem.publication ? "Genel" : "Kurum";
          return (
            <article className="card p-4" key={q.id}>
              <p className="mb-2 text-xs font-semibold text-ink">{scope}{q.institution?.name && (q.sharedItem || q.requestedScope) ? ` · ${q.institution.name}` : ""}</p>
              <Preview row={q} />
              {q.answer && <p className="mt-2 text-xs text-lead">Cevap · {answerLabel(q.type, q.answer)}</p>}
              {q.requestedScope && <p className="mt-2 text-xs text-lead">{q.requestedScope === "GENEL" ? "Genel" : "Kurum"} paylaşımı onay bekliyor.</p>}
              <div className="mt-3 border-t border-rule pt-3">
                <PersonalShare id={q.id} institutionId={session.ownerId} scope={scope} pending={q.requestedScope} hasSharedItem={!!q.sharedItem} sameInstitution={q.sharedItem?.ownerId === session.ownerId} />
                {!q.requestedScope && !q.sharedItem && content && <details className="mt-3">
                  <summary className="cursor-pointer text-sm font-semibold">Düzenle</summary>
                  <PersonalQuestionForm initial={{ ...q, content }} />
                </details>}
              </div>
            </article>
          );
        })}
        {institution?.rows.map((q) => (
          <article className="card p-4" key={q.id}>
            <Preview row={q} image={q.hasImage ? img(q.id) : undefined} />
            {q.answer && <p className="mt-2 text-xs text-lead">Cevap · {q.answer}</p>}
          </article>
        ))}
        {general?.rows.map((q) => (
          <article className="card p-4" key={q.questionId}>
            {q.institutionName && <p className="mb-2 text-xs font-semibold text-ink">{q.institutionName}</p>}
            <Preview row={q} image={q.hasImage ? img(q.questionId, true) : undefined} />
          </article>
        ))}
        {review?.rows.map((q) => (
          <article className="card p-4" key={q.id}>
            <p className="mb-2 text-xs font-semibold text-ink">{q.user.name} · {q.requestedScope === "GENEL" ? "Genel" : "Kurum"}</p>
            <Preview row={q} />
            {q.answer && <p className="mt-2 text-sm">Cevap · {q.answer}</p>}
            {q.explanation && <p className="mt-2 whitespace-pre-wrap text-sm text-lead">{q.explanation}</p>}
            <div className="mt-3 border-t border-rule pt-3"><PublishControls id={q.id} institutionId={review.institutionId} mode="review" general={q.requestedScope === "GENEL"} /></div>
          </article>
        ))}
      </div>
      {(!result || !result.total) && <div className="mt-4"><Empty>{!result ? "Kurum havuzunu görmek için bir kurum seçin. Üyelik için platform yöneticisine ulaşabilirsiniz." :
        review ? "Onay bekleyen paylaşım isteği yok." : personal ? "Henüz kişisel sorunuz yok." :
        subject || grade ? "Bu süzgeçle eşleşen soru yok." : general ? "Genel havuzda henüz soru yayımlanmadı." : "Bu kurumun aktif havuzunda henüz soru yok."}</Empty></div>}
      {pageCount > 1 && <nav aria-label="Soru sayfaları" className="mt-6 flex items-center justify-center gap-3 text-sm">
        {page > 1 && <Link className="btn-secondary" href={href(page - 1)}>Önceki</Link>}
        <span>{page} / {pageCount}</span>
        {page < pageCount && <Link className="btn-secondary" href={href(page + 1)}>Sonraki</Link>}
      </nav>}
    </div>
  );
}
