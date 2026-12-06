"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { stripEmphasis, ANSWERS, answerLabel, BASIS, DIFFICULTY, isBasis, OPTION_LETTERS, QUESTION_TYPES, SIMILAR_KINDS, type BankUsage, type QuestionContent, type QuestionPatch, type QuestionType, type SimilarKind } from "../index";
import { COGNITIVE_LEVELS } from "@/shared/cognitive";
import Drawer from "@/shared/ui/Drawer";
import QuestionView from "./QuestionView";
import { PublishControls } from "./ShareControls";

export type GridItem = {
  id: string;
  subject: string;
  topic: string;
  grade: string;
  difficulty: number;
  level: string;
  answer: string;
  origin: string;
  page: number | null;
  source: { name: string } | null;
  type: string;
  /** Yazılan soruda içerik; kesilmiş soruda null (içerik görseldedir) */
  content: QuestionContent | null;
  hasImage: boolean;
  archived: boolean;
  generalPublished: boolean;
  fromPersonal: boolean;
  /** Yapay zekâ ile eklendi, öğretmen henüz onaylamadı (havuzda ve sınav kurarken görünmez) */
  needsReview: boolean;
  /** Agent'ın emin olmadığı noktalar (yapay zekâ sorusunda; boş = not yok) */
  agentNote: string;
  /** Yapay zekâ sorusunun nasıl yapıldığı (BASIS); elle girilende boş */
  basis: string;
  /** Yapay zekâ sorusunda cevabın kaynağı: key (kaynağın anahtarı) | agent (agent çözdü) */
  answerBy: string;
  /** Kesilmiş sorunun yazıya geçirilmiş metni (arama ve benzerlik için; yoksa null) */
  transcript: QuestionContent | null;
  /** Metni kim çıkardı: AI | MANUAL */
  transcriptBy: string;
  /** Bağlı müfredat satırının kazanımı (yoksa null) */
  outcome: { code: string; text: string; unit: string } | null;
  /** Çözüm / açıklama (boş = yazılmamış) */
  explanation: string;
  /** Kaynak notu (kitap / yayın / sayfa) */
  sourceNote: string;
};

const API = "/api/kurum/soru-havuzu/sorular";

/** "9" → "9. sınıf"; "Seviye-2", "LGS" olduğu gibi */
const gradeLabel = (g: string) => (/^\d+$/.test(g) ? `${g}. sınıf` : g);

const EMPTY_BULK = { subject: "", topic: "", grade: "", difficulty: "", level: "", answer: "" };

/**
 * Havuzdaki sorular: kart ızgarası, karttan cevap işaretleme (türüne göre).
 * Soru seçilince üstteki satır seçim çubuğuna döner (onayla / bilgilerini değiştir / arşive kaldır / sil);
 * bilgileri değiştirme yan panelde yapılır, yalnız doldurulan alanlar değişir.
 */
export default function QuestionGrid({
  items,
  institutionId,
  subjects,
  topics,
  grades,
  usage = {},
  similar = {},
  archive = false,
  review = false,
  reviewAll,
}: {
  items: GridItem[];
  institutionId: string;
  subjects: string[];
  topics: Record<string, string[]>;
  /** Düzey seçenekleri: sınıfların düzeyi (ör. Seviye-2), müfredat ve havuzdaki sorular; sabit liste yok */
  grades: string[];
  /** Sayfadaki soruların kullanım geçmişi (kullanılmamışlar yok) */
  usage?: Record<string, BankUsage>;
  /** Sayfadaki soruların benzer soru sayıları (benzeri olmayanlar yok) */
  similar?: Record<string, { same: number; sibling: number }>;
  /** Arşiv görünümü: toplu işlem "Arşivden çıkar" olur */
  archive?: boolean;
  /** Onay bekleyenler görünümü: toplu işlemlerin başında "Onayla" olur */
  review?: boolean;
  /** Onay görünümünde süzgece (ve seçili gruba) uyan bütün soruların kimlikleri (sayfasız): "tümünü onayla / sil" */
  reviewAll?: { ids: string[]; group: string | null };
}) {
  const router = useRouter();
  const [detail, setDetail] = useState<string | null>(null);
  const shown = detail ? items.find((i) => i.id === detail) : undefined;
  const [sel, setSel] = useState<Set<string>>(new Set());
  const [bulk, setBulk] = useState(EMPTY_BULK);
  const [editing, setEditing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  async function send(method: "PATCH" | "DELETE", ids: string[], set?: QuestionPatch) {
    setBusy(true);
    setMsg(null);
    const res = await fetch(API, { method, headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ids, set }) });
    const json = await res.json().catch(() => ({}));
    setBusy(false);
    if (!res.ok) {
      setMsg({ ok: false, text: json.error ?? "İşlem yapılamadı." });
      return false;
    }
    router.refresh();
    return json as { updated?: number; skipped?: number };
  }

  async function applyBulk() {
    const set: QuestionPatch = {};
    const changes: string[] = [];
    const put = <K extends keyof QuestionPatch>(k: K, v: QuestionPatch[K], label: string) => {
      set[k] = v;
      changes.push(label);
    };
    if (bulk.subject) put("subject", bulk.subject, `ders: ${bulk.subject}`);
    if (bulk.grade) put("grade", bulk.grade, `düzey: ${gradeLabel(bulk.grade)}`);
    if (bulk.topic) put("topic", bulk.topic, `konu: ${bulk.topic}`);
    if (bulk.difficulty) put("difficulty", Number(bulk.difficulty), `zorluk: ${DIFFICULTY[Number(bulk.difficulty)]}`);
    if (bulk.level) put("level", bulk.level, `bilişsel düzey: ${bulk.level}`);
    if (bulk.answer) put("answer", bulk.answer, `doğru cevap: ${bulk.answer}`);
    if (!changes.length) return setMsg({ ok: false, text: "Değiştirmek istediğiniz alanı seçin." });
    const r = await send("PATCH", [...sel], set);
    if (r) {
      const skipped = r.skipped ? `; ${r.skipped} soru test olmadığı için cevabı değişmedi` : "";
      setMsg({ ok: true, text: `${r.updated} soru güncellendi (${changes.join(", ")})${skipped}.` });
      setBulk(EMPTY_BULK);
      setEditing(false);
    }
  }

  async function removeSelected() {
    const used = [...sel].filter((id) => usage[id]).length;
    const warn = used
      ? `\n\n${used} tanesi sınav ya da çalışma kağıdında kullanıldı; silinirse o kitapçıklarda yerleri boş kalır. Silmek yerine arşive kaldırabilirsiniz.`
      : "";
    if (!confirm(`${sel.size} soru havuzdan silinsin mi? Bu işlem geri alınamaz.${warn}`)) return;
    if (await send("DELETE", [...sel])) setSel(new Set());
  }

  /** Arşive kaldırma / arşivden çıkarma: soru silinmez, eski kitapçıklarda yerinde kalır. */
  async function setArchived(ids: string[], archived: boolean) {
    const r = await send("PATCH", ids, { archived });
    if (r) {
      setSel(new Set());
      setDetail(null);
      setMsg({ ok: true, text: archived ? `${ids.length} soru arşive kaldırıldı; havuzda ve sınav kurarken görünmez, eski kitapçıklarda yerinde kalır.` : `${ids.length} soru arşivden çıkarıldı.` });
    }
  }

  /** Onay: yapay zekâ ile eklenen soru havuza ve sınav kurma ekranına geçer. */
  async function approve(ids: string[]) {
    const r = await send("PATCH", ids, { approved: true });
    if (r) {
      setSel(new Set());
      setMsg({ ok: true, text: `${ids.length} soru onaylandı; artık havuzda ve sınav kurarken görünür.` });
    }
  }

  /** Listedeki (bütün sayfalar) onay bekleyenlerin tümü: onayla ya da sil. */
  async function allInList(action: "approve" | "delete") {
    const ids = reviewAll?.ids ?? [];
    if (!ids.length) return;
    if (action === "approve") {
      const risky = reviewAll?.group === "tekrar" || reviewAll?.group === "not" || reviewAll?.group === "cevap";
      if (!confirm(`Listedeki ${ids.length} soru onaylansın mı?${risky ? "\n\nBu gruptaki soruların her birinde incelenmesi gereken bir durum var." : ""}`)) return;
      await approve(ids);
    } else {
      if (!confirm(`Listedeki ${ids.length} soru silinsin mi? Bu işlem geri alınamaz.`)) return;
      const r = await send("DELETE", ids);
      if (r) {
        setSel(new Set());
        setMsg({ ok: true, text: `${ids.length} soru silindi.` });
      }
    }
  }

  async function removeOne(id: string) {
    if (!confirm("Bu soru silinsin mi? Bu işlem geri alınamaz.")) return;
    if (await send("DELETE", [id])) setMsg({ ok: true, text: "Soru silindi." });
  }

  const toggle = (id: string) =>
    setSel((s) => {
      const n = new Set(s);
      if (n.has(id)) n.delete(id);
      else n.add(id);
      return n;
    });
  const allSelected = items.length > 0 && items.every((i) => sel.has(i.id));
  const chosen = items.filter((i) => sel.has(i.id));
  // Seçili soruların şimdiki ders · sınıf durumu (panelde "şu an" satırı) ve ortak ders (konu listesi için)
  const now = new Map<string, number>();
  for (const i of chosen) {
    const k = [i.subject, i.grade && gradeLabel(i.grade)].filter(Boolean).join(" · ");
    now.set(k, (now.get(k) ?? 0) + 1);
  }
  const nowGroups = [...now];
  const commonSubject = new Set(chosen.map((i) => i.subject)).size === 1 ? chosen[0].subject : "";
  const topicSubject = bulk.subject || commonSubject;
  const topicOptions = topicSubject ? topics[topicSubject] ?? [] : [];
  const field = (k: keyof typeof EMPTY_BULK) => ({ value: bulk[k], onChange: (e: React.ChangeEvent<HTMLSelectElement>) => setBulk({ ...bulk, [k]: e.target.value }) });

  return (
    <div>
      {/* Seçim yokken: tümünü seç (+ onay görünümünde listedekilerin tümü); seçim varken aynı satır yapışkan seçim çubuğu olur */}
      <div className={`mb-2 flex flex-wrap items-center gap-2 text-[13px] ${sel.size > 0 ? "card sticky top-14 z-20 px-2.5 py-2 lg:top-2" : ""}`}>
        <label className="flex items-center gap-1.5">
          <input type="checkbox" checked={allSelected} onChange={() => setSel(allSelected ? new Set() : new Set(items.map((i) => i.id)))} />
          {sel.size > 0 ? <b className="font-semibold">{sel.size} soru seçili</b> : "Bu sayfadakilerin tümünü seç"}
        </label>
        {sel.size > 0 ? (
          <>
            {review && (
              <button type="button" className="btn-primary py-1" disabled={busy} onClick={() => approve([...sel])} title="Seçili sorular havuza ve sınav kurma ekranına geçer">
                Seçilenleri onayla
              </button>
            )}
            <button type="button" className="btn-secondary py-1" disabled={busy} onClick={() => setEditing(true)} title="Ders, düzey, konu, zorluk, bilişsel düzey ya da doğru cevabı seçili sorularda birlikte değiştirin">
              Bilgilerini değiştir…
            </button>
            <button type="button" className="btn-secondary py-1" disabled={busy} onClick={() => setArchived([...sel], !archive)}>{archive ? "Arşivden çıkar" : "Arşive kaldır"}</button>
            <button type="button" className="btn-danger py-1" disabled={busy} onClick={removeSelected}>Sil</button>
            <button type="button" className="ml-auto px-1 text-lead hover:text-graphite" onClick={() => setSel(new Set())}>Seçimi kaldır ✕</button>
          </>
        ) : (
          review &&
          reviewAll &&
          reviewAll.ids.length > 0 && (
            <span className="ml-auto flex flex-wrap items-center gap-2">
              <button type="button" className={reviewAll.group === "temiz" ? "btn-primary py-1" : "btn-secondary py-1"} disabled={busy} onClick={() => allInList("approve")}>
                Listedeki {reviewAll.ids.length} sorunun tümünü onayla
              </button>
              {reviewAll.group === "tekrar" && (
                <button type="button" className="btn-danger py-1" disabled={busy} onClick={() => allInList("delete")}>Listedeki {reviewAll.ids.length} soruyu sil</button>
              )}
            </span>
          )
        )}
      </div>
      {msg && <p className={`mb-2 text-sm ${msg.ok ? "text-emerald-700" : "text-red-700"}`}>{msg.text}</p>}

      <Drawer
        open={editing && sel.size > 0}
        title={`Seçili ${sel.size} sorunun bilgilerini değiştir`}
        onClose={() => setEditing(false)}
        footer={
          <>
            <button type="button" className="btn-primary" disabled={busy || !Object.values(bulk).some(Boolean)} onClick={applyBulk}>
              {sel.size} soruda değiştir
            </button>
            <button
              type="button"
              className="btn-secondary"
              onClick={() => {
                setEditing(false);
                setBulk(EMPTY_BULK);
              }}
            >
              Vazgeç
            </button>
          </>
        }
      >
        <div className="space-y-3 text-sm">
          <p className="text-lead">Yalnızca seçtiğiniz alanlar değişir; “değiştirme” olarak bıraktıklarınız her soruda olduğu gibi kalır.</p>
          {nowGroups.length > 0 && (
            <p className="rounded-md bg-mist/60 px-3 py-2 text-[13px]">
              <span className="text-lead">Şu an: </span>
              {nowGroups.map(([k, n]) => `${k} (${n} soru)`).join(", ")}
            </p>
          )}
          <label className="block">
            <span className="text-xs text-lead">Ders</span>
            <select className="input" {...field("subject")} onChange={(e) => setBulk({ ...bulk, subject: e.target.value, topic: "" })}>
              <option value="">— değiştirme —</option>
              {subjects.map((s) => <option key={s} value={s}>{s}</option>)}
            </select>
          </label>
          <label className="block">
            <span className="text-xs text-lead">Düzey</span>
            <select className="input" {...field("grade")}>
              <option value="">— değiştirme —</option>
              {grades.map((g) => <option key={g} value={g}>{gradeLabel(g)}</option>)}
            </select>
          </label>
          <label className="block">
            <span className="text-xs text-lead">Konu {topicSubject && <span className="text-lead/80">({topicSubject} müfredatı ve havuzu)</span>}</span>
            <select className="input" {...field("topic")} disabled={!topicSubject}>
              <option value="">{topicSubject ? "— değiştirme —" : "Seçili soruların dersi farklı: önce ders seçin"}</option>
              {topicOptions.map((t) => <option key={t} value={t}>{t}</option>)}
            </select>
          </label>
          <div className="grid grid-cols-2 gap-3">
            <label className="block">
              <span className="text-xs text-lead">Zorluk</span>
              <select className="input" {...field("difficulty")}>
                <option value="">— değiştirme —</option>
                {Object.entries(DIFFICULTY).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
              </select>
            </label>
            <label className="block">
              <span className="text-xs text-lead">Bilişsel düzey</span>
              <select className="input" {...field("level")}>
                <option value="">— değiştirme —</option>
                {COGNITIVE_LEVELS.map((l) => <option key={l} value={l}>{l}</option>)}
              </select>
            </label>
          </div>
          <label className="block">
            <span className="text-xs text-lead">Doğru cevap <span className="text-lead/80">(yalnız çoktan seçmeli sorulara uygulanır)</span></span>
            <select className="input" {...field("answer")}>
              <option value="">— değiştirme —</option>
              {ANSWERS.map((a) => <option key={a} value={a}>{a}</option>)}
            </select>
          </label>
          {msg && !msg.ok && <p className="text-red-700">{msg.text}</p>}
        </div>
      </Drawer>

      <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">
        {items.map((q) => {
          const on = sel.has(q.id);
          return (
            <li key={q.id} className={`card flex flex-col overflow-hidden ${on ? "ring-2 ring-ink" : ""}`}>
              <div className="border-b border-rule px-2.5 py-1.5 text-[13px]">
                <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                  <input type="checkbox" checked={on} onChange={() => toggle(q.id)} aria-label="Soruyu seç" />
                  {q.origin === "AI" && (
                    <span className="shrink-0 text-xs text-lead" title={`Yapay zekâ agent'ı ile (MCP) eklendi${isBasis(q.basis) ? `: ${BASIS[q.basis].hint.toLocaleLowerCase("tr-TR")}` : ""}`}>
                      YZ{isBasis(q.basis) ? ` · ${BASIS[q.basis].label}` : ""}
                    </span>
                  )}
                  {q.needsReview && (q.basis === "transcribed" || !q.basis) && q.answerBy === "agent" && (
                    <span className="badge shrink-0 bg-amber-100 text-amber-900" title="Cevap anahtarı yoktu; cevabı agent çözdü. Onaylamadan önce cevabı kontrol edin.">Cevabı agent çözdü</span>
                  )}
                  <SimilarBadge s={similar[q.id]} onOpen={() => setDetail(q.id)} />
                  {q.generalPublished && !q.archived && !q.needsReview && (
                    <button type="button" onClick={() => setDetail(q.id)} className="badge shrink-0 bg-ink-soft text-ink">Genel yayında</button>
                  )}
                  {/* Tür, düzey ve zorluk her kartta var: rozet değil, sağda sakin metin (süzgeçte seçilir); rozetler istisnalar için */}
                  <span className="ml-auto shrink-0 text-xs text-lead">
                    <span title={`Soru türü: ${QUESTION_TYPES[q.type as QuestionType]?.label ?? q.type}`}>{QUESTION_TYPES[q.type as QuestionType]?.short ?? q.type}</span>
                    {q.level && <span title="Bilişsel düzey"> · {q.level}</span>}
                    <span title="Zorluk"> · {DIFFICULTY[q.difficulty]}</span>
                  </span>
                </div>
                {/* Ders · sınıf · konu kendi satırında: rozetler arasında kesilip kaybolmasın (uzun konu adı iki satıra kadar) */}
                <p className="mt-1 line-clamp-2 leading-snug" title={[q.subject, q.grade && gradeLabel(q.grade), q.topic || "konu yok"].filter(Boolean).join(" · ")}>
                  <b className="font-semibold">{q.subject}</b>
                  {q.grade && <span className="text-lead"> · {gradeLabel(q.grade)}</span>}
                  {q.topic ? <span className="text-lead"> · {q.topic}</span> : <span className="text-lead"> · konu yok</span>}
                </p>
              </div>
              {q.outcome && (q.outcome.code || q.outcome.text) && (
                <p className="border-b border-rule/60 px-2.5 py-1 text-xs text-lead" title={[q.outcome.unit, q.outcome.code, q.outcome.text].filter(Boolean).join(" · ")}>
                  {/* Kırpma iç öğede: dolgu alanında üçüncü satırın ucu görünmesin */}
                  <span className="line-clamp-2">
                    <span className="font-semibold text-graphite">Kazanım: </span>
                    {q.outcome.code && <b className="mr-1 font-semibold text-graphite">{q.outcome.code}</b>}
                    {q.outcome.text}
                  </span>
                </p>
              )}
              {q.needsReview && q.agentNote && <AgentNote note={q.agentNote} className="border-b border-rule/60 px-2.5 py-1.5" />}
              {q.content ? (
                <div className="relative max-h-80 flex-1 overflow-hidden bg-surface p-3 text-graphite">
                  <QuestionView type={q.type} content={q.content} imageSrc={q.hasImage ? `${API}/${q.id}/gorsel` : null} answer={q.answer} card />
                </div>
              ) : (
                <CutImage src={`${API}/${q.id}/gorsel`} alt={`${q.subject} sorusu`} />
              )}
              <UsageLine q={q} u={usage[q.id]} onOpen={() => setDetail(q.id)} />
              <div className="flex items-center gap-2 border-t border-rule px-2.5 py-1.5">
                <AnswerControl q={q} busy={busy} onSet={(answer) => send("PATCH", [q.id], { answer })} />
                {/* Sağ grup daralmaz (düğmeler kesilmesin); uzun cevap solda kısalır, kaynak metni burada en fazla %60 yer kaplar */}
                <span className="ml-auto flex max-w-[60%] shrink-0 items-center gap-2 text-xs text-lead">
                  {q.explanation && (
                    <button type="button" onClick={() => setDetail(q.id)} className="badge shrink-0 bg-mist text-graphite hover:bg-rule" title="Çözümü göster">Çözümlü</button>
                  )}
                  {!q.content && (
                    <button
                      type="button"
                      onClick={() => setDetail(q.id)}
                      className={`badge shrink-0 hover:bg-rule ${q.transcript ? "bg-mist text-graphite" : "bg-surface text-lead ring-1 ring-rule"}`}
                      title={q.transcript ? `Metni ${q.transcriptBy === "AI" ? "yapay zekâ ile çıkarıldı" : "elle yazıldı"}: aranabilir, benzerleri bulunur` : "Metni yok: aramada ve benzer soru bulmada kullanılamaz. Yazmak için tıklayın"}
                    >
                      {q.transcript ? (q.transcriptBy === "AI" ? "Metin · YZ" : "Metin") : "Metinsiz"}
                    </button>
                  )}
                  {/* Düzey üstteki ders satırında; burada yalnız kaynak */}
                  <span className="truncate" title={[q.sourceNote, q.source ? `${q.source.name}${q.page ? `, s. ${q.page}` : ""}` : ""].filter(Boolean).join(" · ")}>
                    {q.sourceNote || (q.content ? "" : q.source ? `${q.source.name}${q.page ? `, s. ${q.page}` : ""}` : "Kaynak silinmiş")}
                  </span>
                  {q.content && <Link href={`/kurum/soru-havuzu/yaz?id=${q.id}`} className="shrink-0 font-semibold text-graphite hover:underline">Düzenle</Link>}
                  {!usage[q.id] && <button type="button" onClick={() => setDetail(q.id)} className="shrink-0 font-semibold text-graphite hover:underline">Ayrıntı</button>}
                </span>
              </div>
              {q.needsReview && (
                <div className="flex items-center gap-2 border-t border-rule bg-mist/60 px-2.5 py-1.5 text-xs text-lead">
                  {similar[q.id]?.same ? (
                    <button type="button" onClick={() => setDetail(q.id)} className="text-left font-semibold text-amber-800 hover:underline">Havuzda aynısı var: karşılaştırın</button>
                  ) : (
                    <span>Onay bekliyor: onaylanana kadar havuzda ve sınav kurarken görünmez.</span>
                  )}
                  <button type="button" disabled={busy} onClick={() => removeOne(q.id)} className="link-danger ml-auto shrink-0 px-2">Sil</button>
                  <button type="button" disabled={busy} onClick={() => approve([q.id])} className="btn-primary shrink-0 px-3 py-1 text-xs">Onayla</button>
                </div>
              )}
            </li>
          );
        })}
      </ul>

      <Drawer open={!!shown} title="Soru ayrıntısı" onClose={() => setDetail(null)}>
        {shown && (
          <UsageDetail
            key={shown.id}
            q={shown}
            institutionId={institutionId}
            u={usage[shown.id]}
            busy={busy}
            onDifficulty={(d) => send("PATCH", [shown.id], { difficulty: d })}
            onArchive={() => setArchived([shown.id], !shown.archived)}
            onNotes={async (set) => {
              if (await send("PATCH", [shown.id], set)) setMsg({ ok: true, text: "Çözüm ve kaynak kaydedildi." });
            }}
          />
        )}
      </Drawer>
    </div>
  );
}

const fmtDay = (iso: string) => new Date(iso).toLocaleDateString("tr-TR", { day: "numeric", month: "short", year: "numeric" });
const lower = (s: string) => s.toLocaleLowerCase("tr-TR");

/** Kesilmiş (görsel) soru; görsel okunamazsa boş kart yerine yer tutucu gösterilir. */
function CutImage({ src, alt }: { src: string; alt: string }) {
  const [failed, setFailed] = useState(false);
  return (
    <a href={src} target="_blank" rel="noreferrer" className="block flex-1 bg-white p-2" title="Büyük aç">
      {failed ? (
        <span className="flex h-full min-h-24 items-center justify-center rounded border border-dashed border-lead/40 text-xs text-lead">Metin yok · görsel açılamadı</span>
      ) : (
        // eslint-disable-next-line @next/next/no-img-element -- kimlik doğrulamalı route, next/image optimizasyonu kullanılmaz
        <img src={src} alt={alt} loading="lazy" onError={() => setFailed(true)} className="mx-auto max-h-72 w-auto object-contain" />
      )}
    </a>
  );
}

/** Kart üzerindeki tek satırlık kullanım özeti; tıklanınca ayrıntı açılır. */
function UsageLine({ q, u, onOpen }: { q: GridItem; u?: BankUsage; onOpen: () => void }) {
  // Kullanılmamış soru varsayılan durum: ayrı satır açılmaz ("Ayrıntı" alt satırda); "Hiç kullanılmadı" süzgeçte seçilir
  if (!u) return null;
  const parts = [
    u.exams ? `${u.exams} sınav` : "",
    u.worksheets ? `${u.worksheets} çalışma kağıdı` : "",
    u.last ? `son ${fmtDay(u.last)}` : "",
    u.p !== null ? `%${u.p} doğru (${u.n} öğr.)` : "",
  ].filter(Boolean);
  const off = u.measured && u.measured !== q.difficulty;
  return (
    <button type="button" onClick={onOpen} className="block w-full border-t border-rule px-2.5 py-1 text-left text-xs text-lead hover:bg-mist/60" title="Kullanım geçmişini aç">
      <span className="flex justify-between gap-2">
        <span className="truncate">{parts.join(" · ")}</span>
        <span className="shrink-0 font-semibold text-graphite">Ayrıntı</span>
      </span>
      {(u.flag || off || u.classIds.length > 0) && (
        <span className="flex min-w-0 gap-2">
          {u.flag && <span className="shrink-0 font-semibold text-red-700">{u.flag}</span>}
          {!u.flag && off && <span className="shrink-0 text-amber-700">ölçülen: {lower(DIFFICULTY[u.measured!])}</span>}
          {u.classIds.length > 0 && <span className="truncate">Gören: {[...new Set(u.uses.flatMap((x) => x.classes))].sort((a, b) => a.localeCompare(b, "tr")).join(", ")}</span>}
        </span>
      )}
    </button>
  );
}

/** Yan panel: her kullanım (sınav / çalışma kağıdı, tarih, gören sınıflar, sonuç) ve ölçülen zorluk. */
function UsageDetail({
  q,
  institutionId,
  u,
  busy,
  onDifficulty,
  onArchive,
  onNotes,
}: {
  q: GridItem;
  institutionId: string;
  u?: BankUsage;
  busy: boolean;
  onDifficulty: (d: number) => void;
  onArchive: () => void;
  onNotes: (set: { explanation: string; sourceNote: string }) => void;
}) {
  const title = stripEmphasis((q.content ?? q.transcript)?.stem.split("\n")[0] ?? "") || `${q.subject}${q.topic ? ` · ${q.topic}` : ""}`;
  const [explanation, setExplanation] = useState(q.explanation);
  const [sourceNote, setSourceNote] = useState(q.sourceNote);
  const dirty = explanation.trim() !== q.explanation || sourceNote.trim() !== q.sourceNote;
  return (
    <div className="space-y-4 text-sm">
      <p dir="auto" className="line-clamp-3 text-lead">{title}</p>
      {q.agentNote && <AgentNote note={q.agentNote} className="rounded-md px-3 py-2" />}
      {(q.generalPublished || (!q.archived && !q.needsReview && !q.fromPersonal)) && (
        <section className="space-y-2 rounded-md px-3 py-2.5 ring-1 ring-rule">
          <h3 className="text-[13px] font-semibold">Genel paylaşım</h3>
          <PublishControls id={q.id} institutionId={institutionId} mode="publication" general={q.generalPublished} />
        </section>
      )}
      <div className="space-y-2 rounded-md ring-1 ring-rule px-3 py-2.5">
        <label className="block">
          <span className="text-xs text-lead">Çözüm / açıklama</span>
          <textarea dir="auto" className="input min-h-20 resize-y" value={explanation} onChange={(e) => setExplanation(e.target.value)} placeholder="Kitapçıkta “Çözümler” sayfasına basılır." />
        </label>
        <label className="block">
          <span className="text-xs text-lead">Kaynak notu</span>
          <input className="input" maxLength={200} value={sourceNote} onChange={(e) => setSourceNote(e.target.value)} placeholder={q.source ? `Ör. ${q.source.name}${q.page ? `, s. ${q.page}` : ""}` : "Ör. X Yayınları, s. 42"} />
        </label>
        <button type="button" className="btn-primary py-1" disabled={busy || !dirty} onClick={() => onNotes({ explanation, sourceNote })}>Kaydet</button>
      </div>
      {!q.content && <TranscriptEditor key={`${q.id}-${q.transcriptBy}`} q={q} />}
      <SimilarList id={q.id} />
      <h3 className="text-[13px] font-semibold">Kullanım geçmişi</h3>
      {q.outcome && (q.outcome.code || q.outcome.text) && (
        <p className="text-[13px]">
          <span className="text-lead">Kazanım: </span>
          {q.outcome.code && <b>{q.outcome.code} </b>}
          {q.outcome.text}
        </p>
      )}
      {!u ? (
        <p>Bu soru henüz hiçbir sınavda ya da çalışma kağıdında kullanılmadı.</p>
      ) : (
        <>
          <div className="flex flex-wrap gap-x-5 gap-y-1">
            <span><b className="num">{u.exams}</b> sınav</span>
            <span><b className="num">{u.worksheets}</b> çalışma kağıdı</span>
            {u.p !== null && <span><b className="num">%{u.p}</b> doğru · <span className="num">{u.n}</span> öğrenci</span>}
          </div>
          <div className="rounded-md bg-mist/60 px-3 py-2">
            <p>
              Girilen zorluk: <b>{DIFFICULTY[q.difficulty]}</b>
              {u.measured ? (
                <> · sonuçlara göre: <b>{DIFFICULTY[u.measured]}</b></>
              ) : (
                <span className="text-lead"> · ölçülen zorluk için en az 20 öğrencinin sonucu gerekir</span>
              )}
            </p>
            {u.measured && u.measured !== q.difficulty && (
              <button type="button" className="btn-secondary mt-2 py-1" disabled={busy} onClick={() => onDifficulty(u.measured!)}>
                Zorluğu “{DIFFICULTY[u.measured]}” yap
              </button>
            )}
            {u.flag && <p className="mt-1 font-semibold text-red-700">{u.flag} (son sınava göre). Soruyu ve cevap anahtarını kontrol edin.</p>}
          </div>
          <table className="w-full text-[13px]">
            <thead>
              <tr className="text-left text-xs text-lead">
                <th className="py-1 font-normal">Sınav</th>
                <th className="py-1 font-normal">Gören</th>
                <th className="py-1 text-right font-normal">Sonuç</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-rule/70">
              {u.uses.map((x, i) => (
                <tr key={i} className="align-top">
                  <td className="py-1.5 pr-2">
                    <Link href={`/kurum/denemeler/${x.examId}`} className="font-semibold text-graphite hover:underline">{x.name}</Link>
                    <span className="block text-xs text-lead">{fmtDay(x.date)}{x.worksheet ? " · çalışma kağıdı" : ""}</span>
                  </td>
                  <td className="py-1.5 pr-2 text-lead">{x.classes.join(", ") || "—"}</td>
                  <td className="py-1.5 text-right whitespace-nowrap">
                    {x.p !== null ? <>%{x.p} <span className="text-xs text-lead">({x.n})</span></> : <span className="text-xs text-lead">{x.worksheet ? "puanlanmaz" : "sonuç yok"}</span>}
                    {x.flag && <span className="block text-xs text-red-700">{x.flag}</span>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          <p className="text-xs text-lead">Gören sınıf: derse bağlı sınavda dersin sınıfı, ayrıca sonucu okunan öğrencilerin sınıfları. Derse bağlanmamış çalışma kağıdının kime dağıtıldığı bilinmez.</p>
        </>
      )}
      <div className="border-t border-rule pt-3">
        <button type="button" className="btn-secondary" disabled={busy} onClick={onArchive}>{q.archived ? "Arşivden çıkar" : "Arşive kaldır"}</button>
        <p className="mt-1 text-xs text-lead">
          {q.archived ? "Arşivdeki soru havuzda ve sınav kurarken görünmez." : "Arşivdeki soru silinmez: havuzda ve sınav kurarken görünmez, eski kitapçıklarda yerinde kalır."}
        </p>
      </div>
    </div>
  );
}

/** Yapay zekâ agent'ının notu: soruyu yazarken emin olmadığı noktalar. */
function AgentNote({ note, className = "" }: { note: string; className?: string }) {
  return (
    <p dir="auto" className={`whitespace-pre-line bg-amber-50 text-xs text-amber-900 ${className}`}>
      <b className="font-semibold">Agent notu: </b>
      {note}
    </p>
  );
}

/** Kart altındaki cevap: test ve D/Y'de tıklanır; boşluk doldurma ve açık uçluda yazılan cevap gösterilir (Düzenle ile değişir). */
function AnswerControl({ q, busy, onSet }: { q: GridItem; busy: boolean; onSet: (a: string) => void }) {
  const pill = (on: boolean) => `rounded-full border text-[11px] font-semibold ${on ? "border-graphite bg-graphite text-surface" : "border-ink/40 text-lead hover:border-graphite"}`;
  if (q.type === "TF")
    return (
      <div className="flex gap-0.5" role="group" aria-label="Doğru cevap">
        {(["D", "Y"] as const).map((v) => (
          <button key={v} type="button" disabled={busy} aria-pressed={q.answer === v} onClick={() => onSet(q.answer === v ? "" : v)} className={`h-6 px-2 ${pill(q.answer === v)}`}>
            {answerLabel("TF", v)}
          </button>
        ))}
      </div>
    );
  if (q.type === "FILL" || q.type === "OPEN")
    return q.answer ? (
      <span dir="auto" className="min-w-0 truncate text-xs" title={answerLabel(q.type, q.answer)}>Cevap: {answerLabel(q.type, q.answer)}</span>
    ) : (
      <span className={`text-xs ${q.type === "FILL" ? "text-red-700" : "text-lead"}`}>{q.type === "FILL" ? "Cevap yok" : "Örnek cevap yok"}</span>
    );
  const letters = q.content?.options ? OPTION_LETTERS.slice(0, q.content.options.length) : ANSWERS;
  return (
    <div className="flex gap-0.5" role="group" aria-label="Doğru cevap">
      {letters.map((a) => (
        <button key={a} type="button" disabled={busy} aria-pressed={q.answer === a} onClick={() => onSet(q.answer === a ? "" : a)} className={`size-6 ${pill(q.answer === a)}`}>
          {a}
        </button>
      ))}
    </div>
  );
}

/** Kart rozeti: havuzda aynısı (önce) ya da benzeri var; tıklanınca ayrıntı paneli açılır. */
function SimilarBadge({ s, onOpen }: { s?: { same: number; sibling: number }; onOpen: () => void }) {
  if (!s || (!s.same && !s.sibling)) return null;
  const same = s.same > 0;
  return (
    <button
      type="button"
      onClick={onOpen}
      className={`badge shrink-0 ${same ? "bg-amber-100 text-amber-900 hover:bg-amber-200" : "bg-mist text-graphite hover:bg-rule"}`}
      title={same ? `Olası tekrar. ${SIMILAR_KINDS.same.hint}` : SIMILAR_KINDS.sibling.hint}
    >
      {same ? "Aynısı var" : `Benzeri var${s.sibling > 1 ? ` (${s.sibling})` : ""}`}
    </button>
  );
}

type SimilarRow = {
  id: string;
  kind: SimilarKind;
  cut: boolean;
  stem: string;
  options?: string[];
  answer: string;
  type: string;
  topic: string;
  grade: string;
  hasImage: boolean;
  pending: boolean;
  archived: boolean;
};

/** Ayrıntı panelinde benzer sorular (açılınca yüklenir). */
function SimilarList({ id }: { id: string }) {
  const [rows, setRows] = useState<SimilarRow[] | null>(null);
  const [err, setErr] = useState(false);
  useEffect(() => {
    let live = true;
    fetch(`${API}/${id}/benzer`)
      .then((r) => (r.ok ? r.json() : Promise.reject()))
      .then((j) => live && setRows(j.similar ?? []))
      .catch(() => live && setErr(true));
    return () => {
      live = false;
    };
  }, [id]);
  if (err) return <p className="text-xs text-red-700">Benzer sorular yüklenemedi.</p>;
  if (!rows) return <p className="text-xs text-lead">Benzer sorular aranıyor…</p>;
  if (!rows.length) return null;
  return (
    <div className="space-y-2">
      <h3 className="text-[13px] font-semibold">Benzer sorular</h3>
      <ul className="space-y-2">
        {rows.map((r) => (
          <li key={r.id} className="rounded-md ring-1 ring-rule">
            <div className="flex items-center gap-2 border-b border-rule/60 px-2.5 py-1 text-xs text-lead">
              <span className={`badge shrink-0 ${r.kind === "same" ? "bg-amber-100 text-amber-900" : "bg-mist text-graphite"}`} title={SIMILAR_KINDS[r.kind].hint}>{SIMILAR_KINDS[r.kind].label}</span>
              {r.pending && <span>onay bekliyor</span>}
              {r.archived && <span>arşivde</span>}
              <span className="ml-auto truncate">{[r.topic, r.grade ? (/^\d+$/.test(r.grade) ? `${r.grade}. sınıf` : r.grade) : ""].filter(Boolean).join(" · ")}</span>
              {!r.cut && <Link href={`/kurum/soru-havuzu/yaz?id=${r.id}`} className="shrink-0 font-semibold text-graphite hover:underline">Düzenle</Link>}
            </div>
            <div className="max-h-48 overflow-hidden bg-surface p-2.5 text-graphite">
              {r.cut ? (
                // eslint-disable-next-line @next/next/no-img-element -- kimlik doğrulamalı görsel
                <img src={`${API}/${r.id}/gorsel`} alt="" loading="lazy" className="max-h-44 w-auto bg-white object-contain" />
              ) : (
                <QuestionView type={r.type} content={{ stem: r.stem, options: r.options }} imageSrc={r.hasImage ? `${API}/${r.id}/gorsel` : null} answer={r.answer} compact />
              )}
            </div>
          </li>
        ))}
      </ul>
      <p className="text-xs text-lead">Aynı soru: olası tekrar, birini silin ya da arşive kaldırın. Benzer soru: aynı kalıp, başka sayılar; aynı denemede birlikte kullanmayın.</p>
    </div>
  );
}

/**
 * Kesilmiş sorunun metni (arama ve benzer soru bulma için; kitapçıkta soru yine görsel basılır).
 * Yapay zekâ ile çıkarılmışsa işaret edilir; öğretmen düzeltip kaydedebilir (sonra "elle" sayılır).
 */
function TranscriptEditor({ q }: { q: GridItem }) {
  const router = useRouter();
  const [stem, setStem] = useState(q.transcript?.stem ?? "");
  const [options, setOptions] = useState((q.transcript?.options ?? []).join("\n"));
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const mc = q.type === "MC";
  const initial = { stem: q.transcript?.stem ?? "", options: (q.transcript?.options ?? []).join("\n") };
  const dirty = stem.trim() !== initial.stem.trim() || (mc && options.trim() !== initial.options.trim());
  async function save() {
    setBusy(true);
    setMsg(null);
    const res = await fetch(`${API}/${q.id}/metin`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ stem, options: mc ? options.split("\n").map((o) => o.trim()).filter(Boolean) : undefined }),
    });
    const json = await res.json().catch(() => ({}));
    setBusy(false);
    if (!res.ok) return setMsg({ ok: false, text: json.error ?? "Kaydedilemedi." });
    setMsg({ ok: true, text: stem.trim() ? "Metin kaydedildi." : "Metin silindi." });
    router.refresh();
  }
  return (
    <div className="space-y-2 rounded-md px-3 py-2.5 ring-1 ring-rule">
      <div className="flex items-baseline gap-2">
        <span className="text-xs text-lead">Soru metni <span className="text-lead/80">(arama ve benzer soru için; kitapçıkta görsel basılır)</span></span>
        {q.transcriptBy === "AI" && <span className="ml-auto shrink-0 text-xs text-amber-800">yapay zekâ ile çıkarıldı · kontrol edin</span>}
      </div>
      <textarea dir="auto" className="input min-h-20 resize-y" value={stem} onChange={(e) => setStem(e.target.value)} placeholder="Görseldeki soru kökünü yazın." />
      {mc && (
        <label className="block">
          <span className="text-xs text-lead">Şıklar (her satıra bir şık, harfsiz)</span>
          <textarea dir="auto" className="input min-h-16 resize-y" value={options} onChange={(e) => setOptions(e.target.value)} />
        </label>
      )}
      <div className="flex items-center gap-2">
        <button type="button" className="btn-primary py-1" disabled={busy || !dirty} onClick={save}>Kaydet</button>
        {msg && <span className={`text-xs ${msg.ok ? "text-emerald-700" : "text-red-700"}`}>{msg.text}</span>}
      </div>
    </div>
  );
}

