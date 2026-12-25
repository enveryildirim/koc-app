"use client";
import { send } from "@/shared/ui/request";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { useLeaveWarning } from "@/shared/ui/useLeaveWarning";
import { sameSubject } from "@/modules/catalog";
import {
  bookletLetters,
  formatTopicSpec,
  KEY_FIELD,
  LETTERS,
  makeBooklet,
  mappedKey,
  maxScore,
  ORDER_FIELD,
  parseLevelSpec,
  parseTopicSpec,
  resolveScoring,
  Scoring,
  type AltBooklet,
  type ExamSection,
} from "../domain";
import { answeredCount, pasteKey } from "../key-text";

type Sec = ExamSection;
type Init = { name: string; date: string; booklets: number; wrongPer: number; sections: Sec[] };
type OrderTexts = Partial<Record<AltBooklet, string>>;

const ALTS = ["B", "C", "D"] as const;
const keyField = (b: string) => (b === "A" ? "keyA" : KEY_FIELD[b as AltBooklet]);

function sectionOffsets(sections: { count: number }[]) {
  let offset = 0;
  return sections.map((s) => {
    const start = offset;
    offset += s.count;
    return start;
  });
}

const orderTexts = (s: Sec, offset: number): OrderTexts =>
  Object.fromEntries(ALTS.map((b) => [b, (s[ORDER_FIELD[b]] ?? []).map((i) => offset + i + 1).join(" ")]));

function parseOrder(text: string, count: number, offset: number): number[] | undefined | null {
  const nums = text.split(/[\s,;]+/).filter(Boolean).map(Number);
  if (nums.length === 0) return undefined;
  const min = offset + 1;
  const max = offset + count;
  if (nums.length !== count || new Set(nums).size !== count || nums.some((n) => !Number.isInteger(n) || n < min || n > max)) return null;
  return nums.map((n) => n - min);
}

function shiftSectionTexts(
  prevSections: Sec[],
  nextSections: Sec[],
  prevTopics: string[],
  prevLevels: string[],
  prevOrders: OrderTexts[],
  indexMap: number[],
) {
  const oldOffsets = sectionOffsets(prevSections);
  const newOffsets = sectionOffsets(nextSections);
  const topics = indexMap.map((oldIdx, newIdx) => {
    const raw = prevTopics[oldIdx] ?? "";
    if (oldOffsets[oldIdx] === newOffsets[newIdx]) return raw;
    const parsed = parseTopicSpec(raw, prevSections[oldIdx].count, oldOffsets[oldIdx]);
    return parsed.errors.length ? raw : formatTopicSpec(parsed.topics, newOffsets[newIdx]);
  });
  const levels = indexMap.map((oldIdx, newIdx) => {
    const raw = prevLevels[oldIdx] ?? "";
    if (oldOffsets[oldIdx] === newOffsets[newIdx]) return raw;
    const parsed = parseLevelSpec(raw, prevSections[oldIdx].count, oldOffsets[oldIdx]);
    return parsed.errors.length ? raw : formatTopicSpec(parsed.levels, newOffsets[newIdx]);
  });
  const orders = indexMap.map((oldIdx, newIdx) => {
    const raw = prevOrders[oldIdx] ?? {};
    if (oldOffsets[oldIdx] === newOffsets[newIdx]) return raw;
    const next: OrderTexts = {};
    for (const b of ALTS) {
      const text = raw[b];
      if (!text) continue;
      const parsed = parseOrder(text, prevSections[oldIdx].count, oldOffsets[oldIdx]);
      next[b] = parsed ? parsed.map((n) => newOffsets[newIdx] + n + 1).join(" ") : text;
    }
    return next;
  });
  return { topics, levels, orders };
}

export default function KeyEditor({
  examId,
  type,
  initial,
  scoring: initialScoring,
  choices,
  hasResults,
  topicSuggestions = {},
}: {
  examId: string;
  type: string;
  initial: Init;
  scoring: Scoring;
  choices: number;
  hasResults: boolean;
  /** Ders → müfredattaki konu adları (bölüm adıyla eşleşen ders önerilir). */
  topicSuggestions?: Record<string, string[]>;
}) {
  const router = useRouter();
  const [v, setV] = useState(initial);
  const [scoring, setScoring] = useState<Scoring>(initialScoring);
  // Konu ve eşleme metinleri (düzenlenirken serbest metin, kaydederken çözümlenir)
  const initialOffsets = sectionOffsets(initial.sections);
  const [topicText, setTopicText] = useState(initial.sections.map((s, i) => formatTopicSpec(s.topics, initialOffsets[i])));
  const [levelText, setLevelText] = useState(initial.sections.map((s, i) => formatTopicSpec(s.levels, initialOffsets[i])));
  const [orderText, setOrderText] = useState<OrderTexts[]>(initial.sections.map((s, i) => orderTexts(s, initialOffsets[i])));
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  /** Yapıştırılamayan anahtarın nedeni, ilgili alanın altında ("bölüm:kitapçık"). */
  const [pasteError, setPasteError] = useState<{ at: string; text: string } | null>(null);
  const form = JSON.stringify({ v, scoring, topicText, levelText, orderText });
  const [savedForm, setSavedForm] = useState(form);
  useLeaveWarning(form !== savedForm, "Deneme bilgilerindeki değişiklikler kaydedilmedi. Sayfadan çıkarsanız silinir. Çıkılsın mı?");
  const allowed = LETTERS.slice(0, choices);
  const letters = bookletLetters(v.booklets);
  const alts = letters.filter((b): b is AltBooklet => b !== "A");

  const setSec = (i: number, p: Partial<Sec>) => {
    const nextSections = v.sections.map((s, j) => (j === i ? { ...s, ...p } : s));
    setV({ ...v, sections: nextSections });
    if (p.count !== undefined && p.count !== v.sections[i].count) {
      const shifted = shiftSectionTexts(v.sections, nextSections, topicText, levelText, orderText, nextSections.map((_, j) => j));
      setTopicText(shifted.topics);
      setLevelText(shifted.levels);
      setOrderText(shifted.orders);
    }
  };
  const clean = (k: string) => k.toUpperCase().replace(/[^A-E? ]/g, "");
  function setKey(i: number, bk: string, result: ReturnType<typeof pasteKey>) {
    if ("error" in result) return setPasteError({ at: `${i}:${bk}`, text: result.error });
    setPasteError(null);
    setMsg(null);
    setSec(i, { [keyField(bk)]: result.key });
  }
  const setAt = <T,>(arr: T[], i: number, val: T) => arr.map((x, j) => (j === i ? val : x));

  const offsets = sectionOffsets(v.sections);

  async function save() {
    setMsg(null);
    const sections: Sec[] = [];
    for (const [i, s] of v.sections.entries()) {
      const offset = offsets[i];
      const t = parseTopicSpec(topicText[i] ?? "", s.count, offset);
      if (t.errors.length) return setMsg({ ok: false, text: `${s.name} konuları: ${t.errors[0]}` });
      const lv = parseLevelSpec(levelText[i] ?? "", s.count, offset);
      if (lv.errors.length) return setMsg({ ok: false, text: `${s.name} bilişsel düzeyleri: ${lv.errors[0]}` });
      const sec: Sec = { ...s, topics: t.topics, levels: lv.levels };
      for (const b of ALTS) {
        const o = alts.includes(b) ? parseOrder(orderText[i]?.[b] ?? "", s.count, offset) : undefined;
        if (o === null) return setMsg({ ok: false, text: `${s.name}: ${b} eşlemesi ${offset + 1}–${offset + s.count} arası her soru numarasını bir kez içermeli.` });
        if (o) sec[ORDER_FIELD[b]] = o;
        else delete sec[ORDER_FIELD[b]];
      }
      sections.push(sec);
    }
    setBusy(true);
    const r = await send(`/api/org/exams/${examId}`, "PUT", { ...v, sections, scoring });
    setBusy(false);
    if (!r.ok) return setMsg({ ok: false, text: r.error });
    setSavedForm(form);
    // Anahtar parça parça girilebilir: eksik kayıt engellenmez, yalnızca söylenir
    const missing = sections.reduce((n, s) => n + Math.max(0, s.count - answeredCount(s.keyA)), 0);
    setMsg({ ok: true, text: `${hasResults ? "Kaydedildi; tüm sonuçlar ve puanlar yeniden hesaplandı." : "Kaydedildi."}${missing ? ` ${missing} sorunun cevabı eksik; bu sorular puanlanmaz.` : ""}` });
    router.refresh();
  }

  async function remove() {
    if (!confirm("Deneme ve tüm sonuçları silinsin mi?")) return;
    await send(`/api/org/exams/${examId}`, "DELETE");
    router.push("/kurum/denemeler");
    router.refresh();
  }

  function addSection() {
    setV({ ...v, sections: [...v.sections, { name: "Yeni bölüm", count: 10, keyA: "", keyB: "" }] });
    setTopicText([...topicText, ""]);
    setLevelText([...levelText, ""]);
    setOrderText([...orderText, {}]);
    setScoring({ ...scoring, coefs: [...scoring.coefs, 1] });
  }
  function removeSection(i: number) {
    const nextSections = v.sections.filter((_, j) => j !== i);
    const indexMap = v.sections.map((_, j) => j).filter((j) => j !== i);
    const shifted = shiftSectionTexts(v.sections, nextSections, topicText, levelText, orderText, indexMap);
    setV({ ...v, sections: nextSections });
    setTopicText(shifted.topics);
    setLevelText(shifted.levels);
    setOrderText(shifted.orders);
    setScoring({ ...scoring, coefs: scoring.coefs.filter((_, j) => j !== i) });
  }

  const max = maxScore(v.sections, scoring);

  return (
    <div className="space-y-4">
      <div className="card grid gap-4 p-5 sm:grid-cols-4">
        <div className="sm:col-span-2">
          <label className="label">Sınav adı</label>
          <input className="input" value={v.name} onChange={(e) => setV({ ...v, name: e.target.value })} />
        </div>
        <div>
          <label className="label">Tarih</label>
          <input type="date" className="input" value={v.date} onChange={(e) => setV({ ...v, date: e.target.value })} />
        </div>
        <div>
          <label className="label">Kaç yanlış 1 doğruyu götürür</label>
          <input type="number" min={0} max={10} className="input" value={v.wrongPer} onChange={(e) => setV({ ...v, wrongPer: Number(e.target.value) })} />
        </div>
        <label className="flex flex-wrap items-center gap-2 text-sm sm:col-span-4">
          <span className="font-semibold">Kitapçık sayısı</span>
          <select className="input w-auto" disabled={hasResults} value={v.booklets} onChange={(e) => setV({ ...v, booklets: Number(e.target.value) })}>
            <option value={1}>Tek kitapçık</option>
            <option value={2}>2 (A, B)</option>
            <option value={3}>3 (A, B, C)</option>
            <option value={4}>4 (A, B, C, D)</option>
          </select>
          <span className="text-xs text-lead">Birden çok kitapçıkta optik formda kitapçık türü alanı çıkar; sayıyı değiştirirseniz formu yeniden yazdırın.</span>
        </label>
      </div>

      {v.sections.map((s, i) => {
        const offset = offsets[i];
        const parsedTopics = parseTopicSpec(topicText[i] ?? "", s.count, offset);
        const covered = parsedTopics.topics.filter(Boolean).length;
        const rangeEnd = offset + s.count;
        const sampleEnd = Math.min(offset + 4, rangeEnd);
        return (
          <div key={i} className="card p-5">
            <div className="flex flex-wrap items-end gap-3">
              <div className="flex-1">
                <label className="label">Bölüm adı</label>
                <input className="input" disabled={hasResults} value={s.name} onChange={(e) => setSec(i, { name: e.target.value })} />
              </div>
              <div className="w-28">
                <label className="label">Soru sayısı</label>
                <input type="number" min={1} max={120} className="input" disabled={hasResults} value={s.count} onChange={(e) => setSec(i, { count: Number(e.target.value) })} />
              </div>
              {!hasResults && v.sections.length > 1 && <button className="btn-danger" onClick={() => removeSection(i)}>Bölümü sil</button>}
            </div>
            {letters.map((bk) => {
              const k = keyField(bk);
              const mapped = bk === "A" || !s.keyA ? undefined : parseOrder(orderText[i]?.[bk] ?? "", s.count, offset);
              const val = mapped ? mappedKey(s.keyA, mapped) : (s[k] ?? "");
              const bad = val.split("").some((ch) => ch !== " " && ch !== "?" && !allowed.includes(ch));
              return (
                <div key={k} className="mt-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <label className="label mb-0">{letters.length > 1 ? `${bk} kitapçığı` : "Cevap"} anahtarı</label>
                    <div className="flex gap-3 text-xs">
                      <span className={answeredCount(val) === s.count && !bad ? "text-emerald-700" : "text-amber-700"}>
                        {answeredCount(val)}/{s.count} {bad && `· yalnızca ${allowed} kullanılabilir`}
                      </span>
                      {!hasResults && bk !== "A" && s.keyA.length === s.count && (
                        <button
                          className="font-medium text-brand-600"
                          title={`Soruları karıştırarak ${bk} kitapçığı anahtarı ve soru eşlemesi üretir`}
                          onClick={() => {
                            const b = makeBooklet(s.keyA, (Date.now() + bk.charCodeAt(0) * 7919) % 233280);
                            setSec(i, { [k]: b.key });
                            setOrderText(setAt(orderText, i, { ...orderText[i], [bk]: b.order.map((x) => offset + x + 1).join(" ") }));
                          }}
                        >
                          A’dan karıştır (+eşleme)
                        </button>
                      )}
                      {mapped && <span className="text-lead">A kitapçığından hesaplanır</span>}
                    </div>
                  </div>
                  <input
                    className="input mt-1 font-mono tracking-[0.3em]"
                    placeholder={"ör. " + "ABCD".repeat(3)}
                    value={val}
                    readOnly={!!mapped}
                    aria-label={`${s.name} ${letters.length > 1 ? `${bk} kitapçığı ` : ""}cevap anahtarı`}
                    onChange={(e) => {
                      const next = e.target.value;
                      // Telefon klavyesinin pano önerisi "paste" olayı üretmeden birden çok karakter ekler
                      if (next.length > val.length + 1) return setKey(i, bk, pasteKey("", next, s.count, 0, 0, offset));
                      setKey(i, bk, { key: clean(next).slice(0, s.count) });
                    }}
                    onPaste={(e) => {
                      if (mapped) return;
                      e.preventDefault();
                      const el = e.currentTarget;
                      setKey(i, bk, pasteKey(val, e.clipboardData.getData("text/plain"), s.count, el.selectionStart ?? val.length, el.selectionEnd ?? val.length, offset));
                    }}
                  />
                  {pasteError?.at === `${i}:${bk}` && <p role="alert" className="mt-1 text-xs text-red-700">{pasteError.text}</p>}
                  <div className="mt-2 flex flex-wrap gap-1">
                    {Array.from({ length: s.count }, (_, q) => (
                      <span key={q} className="flex w-9 flex-col items-center rounded bg-paper py-0.5 text-[10px] text-lead">
                        {offset + q + 1}
                        <b className={`text-sm ${val[q]?.trim() ? "text-graphite" : "text-slate-300"}`}>{val[q]?.trim() || "·"}</b>
                      </span>
                    ))}
                  </div>
                </div>
              );
            })}

            <details className="mt-4 rounded-lg bg-paper p-3" open={covered > 0}>
              <summary className="cursor-pointer text-sm font-medium">
                Konular ve kazanımlar{" "}
                <span className={`text-xs ${covered === s.count ? "text-emerald-700" : "text-lead"}`}>({covered}/{s.count} soruya konu atandı)</span>
              </summary>
              <p className="mt-2 text-xs text-lead">
                Her satıra <b>soru aralığı: konu</b> yazın (A kitapçığı numaralarıyla), ör. <code>{offset + 1}-{sampleEnd}: Üslü ifadeler</code> veya <code>{rangeEnd}: Olasılık</code>.
                Konu analizi ve karnelerdeki konu başarısı bu bilgiyle hesaplanır.
              </p>
              <textarea
                className="input mt-2 font-mono text-xs"
                rows={4}
                value={topicText[i] ?? ""}
                placeholder={`${offset + 1}-${sampleEnd}: Sözcükte anlam${sampleEnd < rangeEnd ? `\n${sampleEnd + 1}-${rangeEnd}: Paragraf` : ""}`}
                onChange={(e) => setTopicText(setAt(topicText, i, e.target.value))}
              />
              {parsedTopics.errors.length > 0 && <p className="mt-1 text-xs text-red-700">{parsedTopics.errors[0]}</p>}
              <TopicPicker
                topics={[...new Set(Object.entries(topicSuggestions).filter(([subj]) => sameSubject(s.name, subj)).flatMap(([, l]) => l))]}
                count={s.count}
                offset={offset}
                onAdd={(line) => setTopicText(setAt(topicText, i, `${(topicText[i] ?? "").trimEnd()}${(topicText[i] ?? "").trim() ? "\n" : ""}${line}`))}
              />
              {alts.length > 0 && (
                <>
                  <p className="mt-3 text-xs text-lead">
                    <b>Soru eşlemesi (isteğe bağlı):</b> kitapçıktaki {offset + 1}., {offset + 2}., … sorunun A kitapçığındaki numarası, boşlukla ayrılmış. Girilmezse o kitapçıklı
                    öğrenciler konu analizine katılmaz. “A’dan karıştır” eşlemeyi kendiliğinden doldurur.
                  </p>
                  {alts.map((b) => (
                    <label key={b} className="mt-1 flex items-center gap-2">
                      <span className="w-6 text-xs font-semibold">{b}</span>
                      <input
                        className="input font-mono text-xs"
                        disabled={hasResults}
                        value={orderText[i]?.[b] ?? ""}
                        placeholder={Array.from({ length: Math.min(s.count, 8) }, (_, q) => offset + q + 1).reverse().join(" ") + " …"}
                        onChange={(e) => setOrderText(setAt(orderText, i, { ...orderText[i], [b]: e.target.value }))}
                        aria-label={`${s.name} ${b} kitapçığı eşlemesi`}
                      />
                    </label>
                  ))}
                </>
              )}
            </details>
          </div>
        );
      })}

      <div className="card p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="card-title">Tahmini puan ayarları</h2>
          <button className="text-sm font-medium text-brand-600" onClick={() => setScoring(resolveScoring(type, v.sections, null))}>
            Varsayılan katsayılara dön
          </button>
        </div>
        <p className="mt-1 text-xs text-lead">
          Puan = taban puan + Σ (ders neti × katsayı). Varsayılanlar yaklaşık değerlerdir; resmi puan hesaplaması değildir. Kurumunuzun kullandığı katsayıları girebilirsiniz.
        </p>
        <div className="mt-3 grid gap-3 sm:grid-cols-3 lg:grid-cols-4">
          <div>
            <label className="label text-xs">Taban puan</label>
            <input type="number" step="0.001" className="input" value={scoring.base} onChange={(e) => setScoring({ ...scoring, base: Number(e.target.value) })} />
          </div>
          {v.sections.map((s, i) => (
            <div key={i}>
              <label className="label text-xs">{s.name} katsayısı</label>
              <input
                type="number"
                step="0.001"
                min={0}
                className="input"
                value={scoring.coefs[i] ?? 0}
                onChange={(e) => setScoring({ ...scoring, coefs: setAt(scoring.coefs, i, Number(e.target.value)) })}
              />
            </div>
          ))}
        </div>
        <p className="mt-2 text-sm text-lead">Tam net yapan öğrencinin puanı: <b>{max.toLocaleString("tr-TR")}</b></p>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <button className="btn-secondary" disabled={hasResults} onClick={addSection}>+ Bölüm ekle</button>
        <button className="btn-primary" disabled={busy} onClick={save}>{busy ? "Kaydediliyor…" : "Kaydet"}</button>
        {msg && <span className={`text-sm ${msg.ok ? "text-emerald-700" : "text-red-700"}`}>{msg.text}</span>}
        <button className="btn-danger ml-auto" onClick={remove}>Denemeyi sil</button>
      </div>
      <p className="text-xs text-lead">
        Anahtarı yayıncının cevap anahtarından kopyalayıp yapıştırabilirsiniz: “ABCD”, “A B C”, “1-A 2-B” ya da Excel sütunu olabilir. Bölüm yapısını değiştirirseniz optik formu yeniden yazdırın.
      </p>
    </div>
  );
}

/** Müfredattaki konulardan "aralık: konu" satırı ekler. */
function TopicPicker({ topics, count, offset, onAdd }: { topics: string[]; count: number; offset: number; onAdd: (line: string) => void }) {
  const [range, setRange] = useState("");
  const [topic, setTopic] = useState("");
  if (!topics.length) return null;
  const min = offset + 1;
  const max = offset + count;
  const parts = /^\s*(\d+)\s*(?:-\s*(\d+)\s*)?$/.exec(range);
  const start = parts ? Number(parts[1]) : 0;
  const end = parts ? Number(parts[2] ?? parts[1]) : 0;
  const valid = !!parts && start >= min && end <= max && start <= end && !!topic;
  return (
    <div className="mt-2 flex flex-wrap items-center gap-2 text-xs">
      <span className="font-semibold">Müfredattan ekle:</span>
      <input className="input w-20 px-2 py-1 text-xs" placeholder={`ör. ${min}-${Math.min(min + 3, max)}`} value={range} onChange={(e) => setRange(e.target.value)} aria-label="Soru aralığı" />
      <select className="input w-auto max-w-72 px-2 py-1 text-xs" value={topic} onChange={(e) => setTopic(e.target.value)} aria-label="Müfredat konusu">
        <option value="">Konu seçin</option>
        {topics.map((t) => <option key={t} value={t}>{t}</option>)}
      </select>
      <button
        type="button"
        className="btn-secondary px-2 py-1 text-xs"
        disabled={!valid}
        onClick={() => {
          onAdd(`${range.replace(/\s+/g, "")}: ${topic}`);
          // Sonraki aralığa geç: "1-4" → "5-"
          setRange(end < max ? `${end + 1}-` : "");
          setTopic("");
        }}
      >
        Ekle
      </button>
    </div>
  );
}
