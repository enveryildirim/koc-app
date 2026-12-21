"use client";
import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { send } from "@/shared/ui/request";
import { answerLabel, countBlanks, LIMITS, OPTION_LETTERS, QUESTION_TYPES, splitFill, splitPasted, TYPE_ORDER, type DraftQuestion, type QuestionType, type WrittenMeta } from "../index";
import { PASTE_FORMAT_PROMPT } from "../paste";
import QuestionView from "./QuestionView";
import WriterMessage, { type Msg } from "./WriterMessage";
import { API_NEW, blocking, tagsOf, type Common } from "./writerShared";

/* ------------------------------------------------------------------ Yapıştır ve böl */

/** duplicate: kaydetmeden önceki kontrolde havuzda (ya da listede önce) aynısı çıktı; soru listeden çıkarılır. */
type Override = { type?: QuestionType; answer?: string; removed?: boolean; duplicate?: string };
/** Düzeltmeler soru köküne bağlanır; metnin başka yeri değişince kaybolmaz. */
const keyOf = (q: DraftQuestion, i: number) => `${i}:${q.stem.slice(0, 120)}`;

export default function PasteSplitter({ common }: { common: Common }) {
  const [text, setText] = useState("");
  const [over, setOver] = useState<Record<string, Override>>({});
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<Msg | null>(null);
  const parsed = useMemo(() => splitPasted(text), [text]);

  const drafts = parsed.map((q, i) => {
    const k = keyOf(q, i);
    const o = over[k] ?? {};
    const type = o.type ?? q.type;
    const answer = o.answer ?? (o.type && o.type !== q.type ? "" : q.answer);
    const missing = type === "FILL" ? !answer || splitFill(answer).length !== countBlanks(q.stem) : type !== "OPEN" && !answer;
    return { ...q, key: k, type, answer, missing, removed: !!o.removed, duplicate: o.duplicate, problem: blocking({ type, stem: q.stem, options: q.options }) };
  });
  const active = drafts.filter((d) => !d.removed);
  const bad = active.filter((d) => d.problem);
  const noAnswer = active.filter((d) => d.missing);
  const counts = TYPE_ORDER.map((t) => [t, active.filter((d) => d.type === t).length] as const).filter(([, n]) => n);
  const setO = (k: string, p: Override) => setOver((m) => ({ ...m, [k]: { ...m[k], ...p } }));

  /** from / doneBefore: "Yine de kaydet" denince kaldığı gruptan devam eder (önceki gruplar kaydedilmiştir). */
  async function saveAll(confirmed = false, from = 0, doneBefore = 0) {
    if (!common.subject.trim()) return setMsg({ ok: false, text: "Önce dersi seçin." });
    if (!active.length) return setMsg({ ok: false, text: "Kaydedilecek soru yok." });
    if (bad.length) return setMsg({ ok: false, text: `${bad.length} soruda düzeltilmesi gereken sorun var; düzeltin ya da çıkarın.` });
    setBusy(true);
    setMsg(null);
    const metas: WrittenMeta[] = active.map((d) => {
      const blanks = countBlanks(d.stem);
      const fillOk = d.type === "FILL" && splitFill(d.answer).length === blanks;
      return { type: d.type, stem: d.stem, options: d.type === "MC" ? d.options : undefined, answer: d.type === "FILL" && !fillOk ? "" : d.answer, explanation: d.explanation, ...tagsOf(common) };
    });
    // Önce kontrol: aynı sorular listeden çıkarılır, kayıt yapılmaz; kullanıcı kalanları görüp yeniden kaydeder
    if (!confirmed && from === 0) {
      const found: { key: string; text: string }[] = [];
      for (let i = 0; i < metas.length; i += LIMITS.batch) {
        const fd = new FormData();
        fd.set("meta", JSON.stringify(metas.slice(i, i + LIMITS.batch)));
        fd.set("check", "1");
        const r = await send<{ duplicates?: { index: number; text: string }[] }>(API_NEW, "POST", fd);
        if (!r.ok) {
          setBusy(false);
          return setMsg({ ok: false, text: r.error.replace(/(\d+)\. soru/g, (_, n) => `${Number(n) + i}. soru`) });
        }
        // Kullanıcının "Geri al" ile bilerek eklediği soru yeniden çıkarılmaz (kayıtta "Yine de kaydet" onayı sorulur)
        for (const d of (r.data.duplicates ?? []).filter((d) => !active[i + d.index].duplicate))
          found.push({ key: active[i + d.index].key, text: d.text.replace(/^(\d+)\. soru/, (_, n) => `${active[i + Number(n) - 1].no ?? i + Number(n)}. soru`) });
      }
      if (found.length) {
        setBusy(false);
        setOver((m) => ({ ...m, ...Object.fromEntries(found.map((f) => [f.key, { ...m[f.key], removed: true, duplicate: f.text }])) }));
        const left = active.length - found.length;
        return setMsg({
          ok: false,
          text: `${found.length} soru havuzda zaten var; eklenmemesi için listeden çıkarıldı.${left ? ` Kalan ${left} soru için kaydet düğmesine yeniden basın.` : " Kaydedilecek yeni soru kalmadı."}`,
        });
      }
    }
    let done = doneBefore;
    for (let i = from; i < metas.length; i += LIMITS.batch) {
      const fd = new FormData();
      fd.set("meta", JSON.stringify(metas.slice(i, i + LIMITS.batch)));
      if (confirmed && i === from) fd.set("confirm", "1");
      const r = await send<{ created?: number }>(API_NEW, "POST", fd);
      if (!r.ok) {
        setBusy(false);
        const err = r.error.replace(/(\d+)\. soru/g, (_, n) => `${Number(n) + i}. soru`);
        const text = done ? `${done} soru kaydedildi; sonrakiler kaydedilemedi: ${err}` : err;
        const at = i;
        const saved = done;
        return setMsg({ ok: false, text, confirm: r.confirm ? () => saveAll(true, at, saved) : undefined });
      }
      done += r.data.created ?? 0;
    }
    setBusy(false);
    setText("");
    setOver({});
    setMsg({ ok: true, text: `${done} soru havuza eklendi.` });
  }

  return (
    <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
      <section className="min-w-0">
        <label className="label" htmlFor="question-paste">Soruları yapıştırın</label>
        <textarea
          id="question-paste"
          dir="auto"
          className="input min-h-[55vh] resize-y font-mono text-[13px] leading-relaxed"
          value={text}
          onChange={(e) => { setText(e.target.value); setMsg(null); }}
          placeholder={"Word'den, PDF'ten ya da bir metinden kopyalayıp buraya yapıştırın.\n\n1. Soru kökü\nA) …  B) …  C) …  D) …\nCevap: B\n\n2. ( ) Doğru / yanlış yargısı\nCevap: Doğru\n\n3. Boşluklu cümle ___ gibi.\nCevap: kelime"}
        />
        <details className="mt-2 text-[13px] text-lead">
          <summary className="cursor-pointer">Hangi düzen tanınır?</summary>
          <ul className="mt-1 list-disc space-y-0.5 pl-5">
            <li>Her soru numarayla başlar (1. 1) 1- “Soru 1:”). Numara yoksa boş satır soruları ayırır.</li>
            <li>Şıklar ayrı satırda ya da yan yana: A) … B) … — doğru şık önüne * konabilir (*C).</li>
            <li>Sorunun altında “Cevap: C” ya da en sonda “Cevap anahtarı: 1-C 2-A 3-D”.</li>
            <li>Çözüm varsa sorunun sonunda “Çözüm: …” (birden çok satır olabilir).</li>
            <li>“( )” ile başlayan yargı ya da cevabı Doğru/Yanlış olan soru → doğru / yanlış.</li>
            <li>Kökte ___ ya da ..... varsa → boşluk doldurma; birden çok boşluğun cevabı virgülle.</li>
            <li>Bunlar yoksa → açık uçlu. Türü ve cevabı sağdaki listeden düzeltebilirsiniz.</li>
          </ul>
        </details>
        <PastePromptCopy />
      </section>

      <section className="min-w-0">
        <div className="mb-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-[13px]">
          <h2 className="card-title">{active.length ? `${active.length} soru bulundu` : "Önizleme"}</h2>
          {counts.map(([t, n]) => <span key={t} className="text-lead">{QUESTION_TYPES[t].label.toLocaleLowerCase("tr")} {n}</span>)}
          {noAnswer.length > 0 && <span className="text-amber-700">{noAnswer.length} sorunun cevabı eksik</span>}
          {bad.length > 0 && <span className="text-red-700">{bad.length} soruda sorun var</span>}
        </div>
        {!drafts.length ? (
          <p className="rounded-lg border border-dashed border-lead/40 px-4 py-10 text-center text-sm text-lead">Yapıştırdığınız sorular burada ayrı ayrı görünür.</p>
        ) : (
          <ol className="max-h-[62vh] space-y-2 overflow-y-auto pr-1">
            {drafts.map((d, i) => (
              <li key={d.key} className={`card px-3 py-2 ${d.removed ? "opacity-45" : d.problem ? "ring-1 ring-red-300" : ""}`}>
                <div className="mb-1 flex items-center gap-2 text-[13px]">
                  <b className="num">{d.no ?? i + 1}.</b>
                  <select className="input w-auto px-1.5 py-0.5 text-[13px]" value={d.type} disabled={d.removed} onChange={(e) => setO(d.key, { type: e.target.value as QuestionType, answer: undefined })} aria-label="Soru türü">
                    {TYPE_ORDER.map((t) => <option key={t} value={t}>{QUESTION_TYPES[t].label}</option>)}
                  </select>
                  {d.removed ? null : d.problem ? <span className="text-red-700">{d.problem}</span> : d.missing && <span className="text-amber-700">{d.type === "FILL" && d.answer ? "Her boşluğa bir cevap" : "Cevap eksik"}</span>}
                  {d.removed && d.duplicate && <span className="font-semibold text-amber-800">Aynı soru havuzda var</span>}
                  <button type="button" className="ml-auto text-xs text-lead hover:text-graphite" onClick={() => setO(d.key, { removed: !d.removed })}>{d.removed ? "Geri al" : "Çıkar"}</button>
                </div>
                {d.removed && d.duplicate && <p dir="auto" className="text-xs text-lead">{d.no ?? i + 1}. soru: {d.stem.slice(0, 80)}{d.stem.length > 80 ? "…" : ""} · {d.duplicate}</p>}
                {!d.removed && (
                  <>
                    <QuestionView type={d.type} content={{ stem: d.stem, options: d.type === "MC" ? d.options : undefined }} answer={d.answer} />
                    <DraftAnswer d={d} onChange={(answer) => setO(d.key, { answer })} />
                    {d.explanation && <p dir="auto" className="mt-1 line-clamp-2 text-xs text-lead">Çözüm: {d.explanation}</p>}
                  </>
                )}
              </li>
            ))}
          </ol>
        )}
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <button className="btn-primary" disabled={busy || !active.length} onClick={() => saveAll()}>{busy ? "Kaydediliyor…" : `${active.length || ""} soruyu havuza kaydet`.trim()}</button>
          {msg?.ok && <Link href="/kurum/soru-havuzu" className="text-[13px] text-lead hover:text-graphite">Havuzda gör ›</Link>}
        </div>
        {msg && <WriterMessage msg={msg} busy={busy} onCancel={() => setMsg(null)} />}
        <p className="mt-2 text-xs text-lead">Şekilli soruları kaydettikten sonra havuzda “Düzenle” ile görsel ekleyebilirsiniz.</p>
      </section>
    </div>
  );
}

function PastePromptCopy() {
  const [status, setStatus] = useState<"idle" | "copied" | "manual">("idle");

  useEffect(() => {
    if (status !== "copied") return;
    const timer = window.setTimeout(() => setStatus("idle"), 2000);
    return () => window.clearTimeout(timer);
  }, [status]);

  async function copyPrompt() {
    try {
      await navigator.clipboard.writeText(PASTE_FORMAT_PROMPT);
      setStatus("copied");
    } catch {
      setStatus("manual");
    }
  }

  return (
    <div className="mt-2 text-[13px]">
      <button type="button" onClick={copyPrompt} className="min-h-8 rounded text-left font-semibold text-brand-700 underline underline-offset-2 hover:text-graphite">
        {status === "copied" ? "Komut kopyalandı" : "Yapay zekâ komutunu kopyala"}
      </button>
      <span className="sr-only" role="status">{status === "copied" ? "Komut kopyalandı." : ""}</span>
      <p className="text-xs text-lead">Komutu kullandığınız yapay zekâ aracına yapıştırın, sorularınızı ekleyin ve çıktıyı buraya geri yapıştırın.</p>
      {status === "manual" && (
        <div className="mt-2">
          <p role="alert" className="mb-1 text-xs text-lead">Komut kopyalanamadı. Aşağıdaki metni seçip kopyalayın.</p>
          <textarea
            className="input resize-y font-mono text-xs"
            aria-label="Yapay zekâ komutu"
            rows={6}
            readOnly
            value={PASTE_FORMAT_PROMPT}
            onFocus={(e) => e.currentTarget.select()}
          />
        </div>
      )}
    </div>
  );
}

/** Bölünen sorunun cevabını türüne göre düzeltme. */
function DraftAnswer({ d, onChange }: { d: { type: QuestionType; answer: string; options: string[]; stem: string }; onChange: (a: string) => void }) {
  const pill = (on: boolean) => `size-6 rounded-full border text-[11px] font-semibold ${on ? "border-emerald-700 bg-emerald-700 text-surface" : "border-ink/40 text-lead hover:border-graphite"}`;
  if (d.type === "MC")
    return (
      <div className="mt-1.5 flex items-center gap-1 text-xs text-lead">
        Cevap:
        {d.options.map((_, i) => {
          const l = OPTION_LETTERS[i];
          return <button key={l} type="button" aria-pressed={d.answer === l} className={pill(d.answer === l)} onClick={() => onChange(d.answer === l ? "" : l)}>{l}</button>;
        })}
      </div>
    );
  if (d.type === "TF")
    return (
      <div className="mt-1.5 flex items-center gap-1 text-xs text-lead">
        Cevap:
        {(["D", "Y"] as const).map((v) => (
          <button key={v} type="button" aria-pressed={d.answer === v} className={`rounded-md border px-2 py-0.5 font-semibold ${d.answer === v ? "border-emerald-700 bg-emerald-700 text-surface" : "border-ink/40"}`} onClick={() => onChange(d.answer === v ? "" : v)}>
            {answerLabel("TF", v)}
          </button>
        ))}
      </div>
    );
  if (d.type === "FILL") {
    const n = countBlanks(d.stem);
    return (
      <label className="mt-1.5 flex items-center gap-2 text-xs text-lead">
        <span className="shrink-0">Cevap{n > 1 ? `lar (${n}, virgülle)` : ""}:</span>
        <input dir="auto" className="input py-0.5 text-[13px]" value={splitFill(d.answer).join(", ")} onChange={(e) => onChange(e.target.value.split(",").map((s) => s.trim()).join(" | "))} />
      </label>
    );
  }
  return d.answer ? <p dir="auto" className="mt-1.5 text-xs text-lead">Örnek cevap: {d.answer}</p> : null;
}
