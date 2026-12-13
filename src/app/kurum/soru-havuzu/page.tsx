import Link from "next/link";
import { redirect } from "next/navigation";
import { getSession, requireUser } from "@/modules/identity/server";
import { DIFFICULTY, QUESTION_TYPES, TYPE_ORDER } from "@/modules/question-bank";
import { bankSummary, countShareRequests, DUPLICATE_FILTERS, duplicateGroups, isDuplicateFilter, isReviewGroup, listItems, listSources, meaningSearchFilter, REVIEW_GROUPS, reviewQueue, semanticEnabled, similarForItems, type ReviewGroup } from "@/modules/question-bank/server";
import { mergeGrades, mergeSubjectNames, mergeTopicSuggestions } from "@/modules/curriculum";
import { catalogNames } from "@/modules/catalog/server";
import { curriculumTopicNames } from "@/modules/curriculum/server";
import { bankUsage } from "@/modules/exams/server";
import QuestionGrid from "@/modules/question-bank/ui/QuestionGrid";
import QuestionBankTabs, { bankHref, MANAGED_BANK, type BankSearch } from "@/modules/question-bank/ui/QuestionBankTabs";
import BankActions from "@/modules/question-bank/ui/BankActions";
import BankFilters, { type AdvancedBankFilter } from "@/modules/question-bank/ui/BankFilters";
import SharedQuestionViews from "@/modules/question-bank/ui/SharedQuestionViews";
import { Empty, PageHeader } from "@/shared/ui/kurum";
import FirstUse from "@/shared/ui/FirstUse";

export const dynamic = "force-dynamic";

type Search = BankSearch & { topic?: string; difficulty?: string; type?: string; source?: string; missing?: string; usage?: string; unseen?: string; status?: string; review?: string; similar?: string; q?: string; meaning?: string };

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
  const meaningSearch = semanticEnabled() && !archive && !review && !dupFilter;
  const ranked = meaningSearch && sp.meaning === "1" && typeof sp.q === "string" && sp.q.trim()
    ? await meaningSearchFilter(ownerId, filter)
    : null;
  const [summary, sources, list, curTopics, catalog, shareRequests] = await Promise.all([
    bankSummary(ownerId, Object.keys(usage.usage), { archived: archive, review }),
    listSources(ownerId),
    listItems(ownerId, ranked?.filter ?? filter, page),
    curriculumTopicNames(ownerId),
    catalogNames(ownerId),
    countShareRequests(ownerId),
  ]);
  // Toplu değiştirmede ve süzgeçte ders / düzey seçenekleri ders kataloğundan (soru yazma ekranıyla aynı)
  const grades = mergeGrades(catalog.grades, summary.grades);
  // Sayfadaki soruların benzerleri (karttaki "Aynısı var" / "Benzeri var" rozeti; ayrıntı panelde açılır)
  const sim = await similarForItems(ownerId, list.items.map((i) => i.id));
  const similar = Object.fromEntries([...sim].map(([id, hs]) => [id, { same: hs.filter((h) => h.kind === "same").length, sibling: hs.filter((h) => h.kind === "sibling").length }]));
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
    Object.entries(summary.filterTopics).map(([s, list]) => {
      const order = curTopics[s] ?? [];
      const rank = (t: string) => (order.indexOf(t) + 1 || order.length + 1);
      return [s, [...list].sort((a, b) => rank(a) - rank(b) || a.localeCompare(b, "tr"))];
    }),
  );
  const advanced: AdvancedBankFilter[] = [
    { name: "difficulty", label: "Zorluk", options: Object.entries(DIFFICULTY) },
    { name: "type", label: "Soru türü", options: TYPE_ORDER.map((type) => [type, QUESTION_TYPES[type].label]) },
  ];
  if (sources.length || sp.source) advanced.push({
    name: "source", label: "Kaynak", options: sources.map(({ id, name }) => [id, name]),
  });
  advanced.push({ name: "usage", label: "Kullanım", options: [
    ["unused", "Hiç kullanılmamış"], ["most", "En çok kullanılan"], ["flagged", "Sorunlu (sonuçlara göre)"],
  ] });
  if (usage.classes.length || sp.unseen) advanced.push({
    name: "unseen", label: "Görmeyen sınıf", options: usage.classes.map((c) => [c.id, c.name]),
  });
  if (!archive && !review) advanced.push({ name: "similar", label: "Tekrar", options: Object.entries(DUPLICATE_FILTERS) });
  advanced.push({ name: "missing", label: "Eksik bilgi", options: [
    ["cevap", "Cevabı girilmemiş"], ["konu", "Konusu girilmemiş"], ["kazanim", "Kazanımı bağlı değil"], ["cozum", "Çözümü yazılmamış"],
  ] });

  const status = review ? "review" : archive ? "archived" : "";
  const scope: Record<string, string> = {};
  if (status) scope.status = status;
  if (group) scope.review = group;
  const values = Object.fromEntries(["q", "subject", "topic", "grade", ...(meaningSearch ? ["meaning"] : []), ...advanced.map(({ name }) => name)].flatMap((name) => {
    const value = sp[name as keyof Search];
    return typeof value === "string" && value ? [[name, value]] : [];
  }));
  const shortcuts = status ? [] : [
    { name: "missing", value: "cevap", label: "Cevabı girilmemiş", count: summary.noAnswer },
    { name: "usage", value: "unused", label: "Hiç kullanılmamış", count: summary.unused ?? 0 },
  ].filter((shortcut) => shortcut.count > 0);

  const searchKey = bankHref("org", true, { ...scope, ...values });
  const pages = Math.ceil(list.total / list.pageSize);
  const href = (s: number) => bankHref("org", true, { ...scope, ...values, page: String(s) });
  const modes = [
    { key: "", label: "Kullanımda" },
    { key: "review", label: "Onay bekleyen", count: summary.pending },
    { key: "archived", label: "Arşiv", count: summary.archived },
  ];

  return (
    <div>
      <PageHeader title="Soru havuzu" actions={<BankActions />} />
      <QuestionBankTabs active="org" managed personal={!!session?.account} pending={shareRequests} />

      {(!status && summary.total === 0 && !summary.archived && !summary.pending) ? (
        <FirstUse
          title="Soru havuzunu doldurun"
          actions={
            <>
              <Link href="/kurum/soru-havuzu/kaynaklar" className="btn-primary">PDF / fotoğraf yükle</Link>
              <Link href="/kurum/soru-havuzu/yaz?mode=paste" className="btn-secondary">Word&apos;den yapıştır</Link>
              <Link href="/kurum/soru-havuzu/yaz" className="btn-secondary">Soru yaz</Link>
            </>
          }
        >
          Havuzdaki sorulardan deneme ve yazılı kâğıdı hazırlanır; sorular ders, düzey ve kazanımla etiketlenir. Kitap PDF&apos;i ya da sayfa
          fotoğrafı yüklerseniz sorular otomatik bulunur, siz düzeltip havuza eklersiniz.
        </FirstUse>
      ) : (
        <>
          <nav className="no-print mb-3 flex flex-wrap gap-1" aria-label="Soru durumu">
            {modes.map(({ key, label, count }) => (
              <Link
                key={key}
                href={bankHref("org", true, key ? { status: key } : {})}
                aria-current={status === key ? "page" : undefined}
                className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1 text-[13px] ${status === key ? "bg-mist font-semibold text-graphite" : "text-lead hover:bg-paper hover:text-graphite"}`}
              >
                {label}
                {!!count && <span className={`num ${key === "review" ? "text-amber-700" : "text-lead"}`}>{count.toLocaleString("tr-TR")}</span>}
              </Link>
            ))}
          </nav>
          <BankFilters
            key={searchKey}
            subjects={Object.keys(topicsBySubject).sort((a, b) => a.localeCompare(b, "tr"))}
            topics={topicsBySubject}
            grades={grades}
            values={values}
            scope={scope}
            advanced={advanced}
            meaningSearch={meaningSearch}
            shortcuts={shortcuts}
          />
          {ranked?.status === "preparing" && <p className="mb-3 text-[13px] text-lead" role="status">Bu kapsamda anlam sonuçları henüz hazır değil. Kelime eşleşmeleri gösteriliyor.</p>}
          {ranked?.status === "literal" && <p className="mb-3 text-[13px] text-lead" role="status">Aramada sayı ve işlem işaretleri birebir eşleştirildi.</p>}
          {review && <p className="mb-2 text-[13px] text-lead">Yapay zekâ ile eklenen sorular, onaylandığında kurum havuzuna ve sınav hazırlamaya açılır.</p>}

          {queue && queue.total > 0 && (
            <nav className="no-print mb-3 flex flex-wrap items-center gap-1.5 text-[13px]" aria-label="Onay grupları">
              {([null, ...Object.keys(REVIEW_GROUPS)] as (ReviewGroup | null)[]).map((g) => {
                const n = g ? queue.groups[g].length : queue.total;
                const url = bankHref("org", true, { ...values, status: "review", ...(g ? { review: g } : {}) });
                return (
                  <Link
                    key={g ?? "hepsi"}
                    href={url}
                    aria-current={group === g ? "true" : undefined}
                    className={`rounded-md px-2.5 py-1 ${group === g ? "bg-graphite font-semibold text-surface" : "text-lead ring-1 ring-rule hover:text-graphite"} ${!n && g ? "opacity-50" : ""}`}
                  >
                    {g ? REVIEW_GROUPS[g] : "Tümü"} <span className="num">{n.toLocaleString("tr-TR")}</span>
                  </Link>
                );
              })}
            </nav>
          )}

          {list.items.length === 0 ? (
            <Empty>{archive ? "Arşivde bu filtreye uygun soru yok." : review ? "Onay bekleyen soru yok." : dupFilter ? "Havuzda tekrar eden soru yok." : "Bu filtreye uygun soru yok."}</Empty>
          ) : (
            <QuestionGrid key={href(page)} items={list.items} resultCount={list.total} institutionId={ownerId} subjects={subjects} topics={suggestions} grades={grades} usage={pageUsage} similar={similar} duplicates={duplicates} archive={archive} review={review} reviewAll={queue ? { ids: group ? queue.groups[group] : queue.ids, group } : undefined} />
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
