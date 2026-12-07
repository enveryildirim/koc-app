import Link from "next/link";
import { redirect } from "next/navigation";
import { getSession, requireUser } from "@/modules/identity/server";
import { DIFFICULTY, QUESTION_TYPES, TYPE_ORDER } from "@/modules/question-bank";
import { bankSummary, countShareRequests, DUPLICATE_FILTERS, duplicateGroups, isDuplicateFilter, isReviewGroup, listItems, listSources, REVIEW_GROUPS, reviewQueue, similarForItems, type ReviewGroup } from "@/modules/question-bank/server";
import { mergeGrades, mergeSubjectNames, mergeTopicSuggestions } from "@/modules/curriculum";
import { catalogNames } from "@/modules/catalog/server";
import { curriculumTopicNames } from "@/modules/curriculum/server";
import { bankUsage } from "@/modules/exams/server";
import QuestionGrid from "@/modules/question-bank/ui/QuestionGrid";
import QuestionBankTabs, { MANAGED_BANK, type BankSearch } from "@/modules/question-bank/ui/QuestionBankTabs";
import SharedQuestionViews from "@/modules/question-bank/ui/SharedQuestionViews";
import SubjectTopicFilter from "@/modules/question-bank/ui/SubjectTopicFilter";
import { Empty, Kpi, PageHeader } from "@/shared/ui/kurum";

export const dynamic = "force-dynamic";

type Search = BankSearch & { topic?: string; difficulty?: string; type?: string; source?: string; missing?: string; usage?: string; unseen?: string; status?: string; review?: string; similar?: string; q?: string };

/** Kullanım süzgeçleri: kullanım kayıtta değil, denemelerden hesaplanır (exams > bankUsage). */
function usageFilter(usage: Awaited<ReturnType<typeof bankUsage>>["usage"], sp: Search) {
  const used = Object.keys(usage);
  const f: { only?: string[]; except?: string[]; rank?: string[] } = {};
  if (sp.usage === "unused") f.except = used;
  if (sp.usage === "most") {
    f.only = used;
    f.rank = [...used].sort((a, b) => usage[b].uses.length - usage[a].uses.length || (usage[b].last ?? "").localeCompare(usage[a].last ?? ""));
  }
  if (sp.usage === "flagged") f.only = used.filter((id) => usage[id].flag);
  const unseen = sp.unseen;
  if (unseen) f.except = [...(f.except ?? []), ...used.filter((id) => usage[id].classIds.includes(unseen))];
  return f;
}

export default async function Page({ searchParams }: { searchParams: Promise<Search> }) {
  const [session, sp] = await Promise.all([getSession(), searchParams]);
  const { id: ownerId } = await requireUser(session);
  if (sp.view === "personal" && !session?.account) redirect(MANAGED_BANK);
  if (session && (sp.view === "personal" || sp.view === "general" || sp.view === "review")) {
    return <SharedQuestionViews session={session} search={sp} view={sp.view} managed />;
  }
  const page = Math.max(1, Number(sp.page) || 1);
  // Sayfa okur, yazmaz: havuzun toparlanması (tidyBank) müfredat / katalog değişince, görsel parmak izi sunucu açılışında yapılır
  const usage = await bankUsage(ownerId);
  const archive = sp.status === "archived";
  const review = sp.status === "review";
  const filter = { subject: sp.subject, grade: sp.grade, topic: sp.topic, difficulty: sp.difficulty, type: sp.type, sourceId: sp.source, missing: sp.missing, q: sp.q, archived: archive, review, ...usageFilter(usage.usage, sp) };
  // Onay kuyruğu: süzgece uyan bütün onay bekleyenler gruplara ayrılır; ?review= ile bir grup gösterilir
  const queue = review ? await reviewQueue(ownerId, filter) : null;
  const group: ReviewGroup | null = review && isReviewGroup(sp.review) ? sp.review : null;
  const only = filter.only;
  if (queue && group) filter.only = only ? queue.groups[group].filter((id) => only.includes(id)) : queue.groups[group];
  // Tekrar süzgeci: aynı (ya da benzer) sorular gruplar hâlinde yan yana. Her grupta kalacak soru başta:
  // kullanılmış olan (kitapçıklarda yeri var), yoksa en eski. "Tekrarları seç" diğerlerini seçer.
  const dupFilter = !archive && !review && isDuplicateFilter(sp.similar) ? sp.similar : null;
  const dupGroups = dupFilter
    ? (await duplicateGroups(ownerId, dupFilter)).map((g) => [...g].sort((a, b) => Number(!!usage.usage[b]) - Number(!!usage.usage[a])))
    : [];
  if (dupFilter) {
    const before = filter.only && new Set(filter.only);
    const ordered = dupGroups.flat().filter((id) => !before || before.has(id));
    filter.only = ordered;
    filter.rank = ordered;
  }
  const [summary, sources, list, curTopics, catalog, shareRequests] = await Promise.all([
    bankSummary(ownerId, Object.keys(usage.usage)),
    listSources(ownerId),
    listItems(ownerId, filter, page),
    curriculumTopicNames(ownerId),
    catalogNames(ownerId),
    countShareRequests(ownerId),
  ]);
  // Toplu değiştirmede ve süzgeçte ders / düzey seçenekleri ders kataloğundan (soru yazma ekranıyla aynı)
  const grades = mergeGrades(catalog.grades, summary.grades);
  // Sayfadaki soruların benzerleri (karttaki "Aynısı var" / "Benzeri var" rozeti; ayrıntı panelde açılır)
  const sim = await similarForItems(ownerId, list.items.map((i) => i.id));
  const similar = Object.fromEntries([...sim].map(([id, hs]) => [id, { same: hs.filter((h) => h.kind === "same").length, sibling: hs.filter((h) => h.kind === "sibling").length }]));
  const unused = summary.unused ?? 0;
  const groupOf = new Map(dupGroups.flatMap((g, i) => g.map((id) => [id, i + 1] as const)));
  const duplicates = dupFilter
    ? {
        group: Object.fromEntries(list.items.flatMap((i) => (groupOf.has(i.id) ? [[i.id, groupOf.get(i.id) ?? 0]] : []))),
        keep: list.items.filter((i) => dupGroups[(groupOf.get(i.id) ?? 0) - 1]?.[0] === i.id).map((i) => i.id),
      }
    : undefined;
  const pageUsage = Object.fromEntries(list.items.flatMap((i) => (usage.usage[i.id] ? [[i.id, usage.usage[i.id]]] : [])));
  // Düzenleme önerileri: müfredat konuları önce (havuzda olmasa da seçilebilsin)
  const suggestions = mergeTopicSuggestions(curTopics, summary.topics);
  const subjects = mergeSubjectNames(catalog.subjects, summary.subjects, review ? summary.pendingSubjects : []);
  // Süzgeçteki konular: her dersin havuzdaki konuları, müfredat sırasıyla (müfredatta olmayanlar sonda, alfabetik)
  const topicsBySubject = Object.fromEntries(
    Object.entries(summary.topics).map(([s, list]) => {
      const order = curTopics[s] ?? [];
      const rank = (t: string) => (order.indexOf(t) + 1 || order.length + 1);
      return [s, [...list].sort((a, b) => rank(a) - rank(b) || a.localeCompare(b, "tr"))];
    }),
  );
  const pages = Math.ceil(list.total / list.pageSize);
  const filtered = Object.entries(sp).some(([k, v]) => k !== "page" && v);
  const href = (s: number) => `?${new URLSearchParams({ ...Object.fromEntries(Object.entries(sp).filter(([, v]) => v)), page: String(s) })}`;

  return (
    <div>
      <PageHeader
        title="Soru havuzu"
        sub="Yazdığınız, yapıştırdığınız ya da PDF ve fotoğraftan kestiğiniz sorular."
        actions={
          <>
            <Link href="/kurum/soru-havuzu/baglanti" className="self-center px-1 text-[13px] text-lead hover:text-graphite" title="Agent'ları (Claude Code, Cursor…) soru havuzuna bağlama">Yapay zekâ bağlantısı</Link>
            <Link href="/kurum/denemeler/havuzdan" className="btn-secondary">Havuzdan sınav</Link>
            <Link href="/kurum/soru-havuzu/kaynaklar" className="btn-secondary">Kaynaktan soru kes</Link>
            <Link href="/kurum/soru-havuzu/yaz" className="btn-primary">+ Soru yaz</Link>
          </>
        }
      />
      <QuestionBankTabs active="org" managed personal={!!session?.account} pending={shareRequests} />

      <div className="mb-4 grid grid-cols-3 gap-2">
        <Kpi
          label="Soru"
          value={summary.total}
          hint={TYPE_ORDER.filter((t) => summary.byType[t]).map((t) => `${QUESTION_TYPES[t].short} ${summary.byType[t]}`).join(" · ") || `${summary.subjects.length} ders`}
        />
        <Kpi
          label="Cevabı girilmemiş"
          value={summary.noAnswer}
          hint={
            summary.noAnswer ? <Link href="?missing=cevap" className="underline">Listele</Link> : "Hepsi tamam"
          }
        />
        <Kpi label="Hiç kullanılmamış" value={unused} hint={unused ? <Link href="?usage=unused" className="underline">Listele</Link> : "Hepsi kullanıldı"} />
      </div>

      {summary.pending > 0 && !review && (
        <p className="mb-3 rounded-md bg-mist px-3 py-2 text-sm">
          Yapay zekâ ile eklenen <b className="num">{summary.pending}</b> soru onay bekliyor; onaylanana kadar havuzda ve sınav kurarken görünmez.{" "}
          <Link href="?status=review" className="font-semibold text-graphite underline">İncele ve onayla</Link>
        </p>
      )}

      {summary.total === 0 && !summary.archived && !summary.pending ? (
        <Empty>
          Havuz boş. <Link href="/kurum/soru-havuzu/yaz" className="font-semibold text-graphite underline">Soru yazın</Link>,{" "}
          <Link href="/kurum/soru-havuzu/yaz?mode=paste" className="font-semibold text-graphite underline">Word&apos;deki soruları yapıştırın</Link> ya da{" "}
          <Link href="/kurum/soru-havuzu/kaynaklar" className="font-semibold text-graphite underline">bir PDF / sayfa fotoğrafı yükleyin</Link>, sorular otomatik bulunsun.
        </Empty>
      ) : (
        <>
          <form className="no-print mb-3 flex flex-wrap items-center gap-2">
            <SubjectTopicFilter subjects={review ? summary.pendingSubjects : summary.subjects} topics={topicsBySubject} subject={sp.subject} topic={sp.topic} />
            {grades.length > 0 && <select name="grade" defaultValue={sp.grade ?? ""} className="input w-auto" aria-label="Düzey">
              <option value="">Her düzey</option>
              {grades.map((grade) => <option key={grade} value={grade}>{/^\d+$/.test(grade) ? `${grade}. sınıf` : grade}</option>)}
            </select>}
            <select name="difficulty" defaultValue={sp.difficulty ?? ""} className="input w-auto" aria-label="Zorluk">
              <option value="">Her zorluk</option>
              {Object.entries(DIFFICULTY).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
            </select>
            <select name="type" defaultValue={sp.type ?? ""} className="input w-auto" aria-label="Soru türü">
              <option value="">Her tür</option>
              {TYPE_ORDER.map((t) => <option key={t} value={t}>{QUESTION_TYPES[t].label}</option>)}
            </select>
            <select name="source" defaultValue={sp.source ?? ""} className="input w-auto max-w-56" aria-label="Kaynak">
              <option value="">Tüm kaynaklar</option>
              {sources.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
            </select>
            <select name="usage" defaultValue={sp.usage ?? ""} className="input w-auto" aria-label="Kullanım">
              <option value="">Kullanım: hepsi</option>
              <option value="unused">Hiç kullanılmamış</option>
              <option value="most">En çok kullanılan</option>
              <option value="flagged">Sorunlu (sonuçlara göre)</option>
            </select>
            {usage.classes.length > 0 && (
              <select name="unseen" defaultValue={sp.unseen ?? ""} className="input w-auto" aria-label="Görmeyen sınıf">
                <option value="">Sınıf: hepsi</option>
                {usage.classes.map((c) => <option key={c.id} value={c.id}>{c.name} görmedi</option>)}
              </select>
            )}
            {!archive && !review && (
              <select name="similar" defaultValue={sp.similar ?? ""} className="input w-auto" aria-label="Tekrar">
                <option value="">Tekrar: hepsi</option>
                {Object.entries(DUPLICATE_FILTERS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
              </select>
            )}
            <select name="missing" defaultValue={sp.missing ?? ""} className="input w-auto" aria-label="Eksik bilgi">
              <option value="">Eksik bilgi: hepsi</option>
              <option value="cevap">Cevabı girilmemiş</option>
              <option value="konu">Konusu girilmemiş</option>
              <option value="kazanim">Kazanımı bağlı değil</option>
              <option value="cozum">Çözümü yazılmamış</option>
            </select>
            {(summary.archived > 0 || summary.pending > 0 || archive || review) && (
              <select name="status" defaultValue={sp.status ?? ""} className="input w-auto" aria-label="Durum">
                <option value="">Kullanımda</option>
                <option value="review">Onay bekleyen ({summary.pending})</option>
                <option value="archived">Arşiv ({summary.archived})</option>
              </select>
            )}
            {group && <input type="hidden" name="review" value={group} />}
            <input name="q" defaultValue={sp.q ?? ""} placeholder="Ders, konu ya da metinde ara" className="input w-40" />
            <button className="btn-secondary">Filtrele</button>
            {filtered && <Link href="/kurum/soru-havuzu" className="text-[13px] text-lead hover:text-graphite">Temizle</Link>}
            <span className="ml-auto text-[13px] text-lead">{list.total} soru</span>
          </form>

          {queue && queue.total > 0 && (
            <nav className="no-print mb-3 flex flex-wrap items-center gap-1.5 text-[13px]" aria-label="Onay grupları">
              <span className="mr-1 text-lead">Onay bekleyen {queue.total} soru:</span>
              {([null, ...Object.keys(REVIEW_GROUPS)] as (ReviewGroup | null)[]).map((g) => {
                const n = g ? queue.groups[g].length : queue.total;
                const params = new URLSearchParams({ ...Object.fromEntries(Object.entries(sp).filter(([k, v]) => v && k !== "review" && k !== "page")), ...(g ? { review: g } : {}) });
                return (
                  <Link
                    key={g ?? "hepsi"}
                    href={`?${params}`}
                    aria-current={group === g ? "true" : undefined}
                    className={`rounded-md px-2.5 py-1 ${group === g ? "bg-graphite font-semibold text-surface" : "text-lead ring-1 ring-rule hover:text-graphite"} ${!n && g ? "opacity-50" : ""}`}
                  >
                    {g ? REVIEW_GROUPS[g] : "Hepsi"} <span className="num">{n}</span>
                  </Link>
                );
              })}
            </nav>
          )}

          {list.items.length === 0 ? (
            <Empty>{archive ? "Arşivde bu filtreye uygun soru yok." : review ? "Onay bekleyen soru yok." : dupFilter ? "Havuzda tekrar eden soru yok." : "Bu filtreye uygun soru yok."}</Empty>
          ) : (
            <QuestionGrid items={list.items} institutionId={ownerId} subjects={subjects} topics={suggestions} grades={grades} usage={pageUsage} similar={similar} duplicates={duplicates} archive={archive} review={review} reviewAll={queue ? { ids: group ? queue.groups[group] : queue.ids, group } : undefined} />
          )}

          {pages > 1 && (
            <nav className="mt-4 flex items-center justify-center gap-3 text-sm" aria-label="Sayfalar">
              {page > 1 && <Link href={href(page - 1)} className="btn-secondary">‹ Önceki</Link>}
              <span className="num text-lead">{page} / {pages}</span>
              {page < pages && <Link href={href(page + 1)} className="btn-secondary">Sonraki ›</Link>}
            </nav>
          )}
        </>
      )}
    </div>
  );
}
