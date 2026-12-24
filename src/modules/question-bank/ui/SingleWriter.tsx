"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { send } from "@/shared/ui/request";
import { countBlanks, MAX_OPTIONS, OPTION_LETTERS, QUESTION_TYPES, splitFill, stripEmphasis, TYPE_ORDER, type QuestionType, type WrittenMeta } from "../index";
import QuestionView from "./QuestionView";
import WriterMessage, { type Msg } from "./WriterMessage";
import { API_ITEM, API_NEW, blocking, fitImage, tagsOf, trimOptions, type Common, type EditItem } from "./writerShared";

/* ------------------------------------------------------------------ Tek tek yaz */

type Draft = { type: QuestionType; stem: string; options: string[]; answer: string; fill: string[]; explanation: string };
const emptyDraft = (type: QuestionType, n: number): Draft => ({ type, stem: "", options: Array(n).fill(""), answer: "", fill: [], explanation: "" });

/** `returnTo`: soru bir iş akışından (ör. dönem denemesi hazırlığı) yazılıyorsa "Kaydet ve dön" oraya götürür. */
export default function SingleWriter({ common, setCommon, edit, returnTo, onUnsaved, onDone }: {
  common: Common;
  setCommon: (p: Partial<Common>) => void;
  edit?: EditItem | null;
  returnTo?: string;
  /** Kaydedilmemiş yazı olup olmadığı (çıkış uyarısı için) */
  onUnsaved: (unsaved: boolean) => void;
  /** Kaydedildi, başka sayfaya geçiliyor */
  onDone: () => void;
}) {
  const router = useRouter();
  const [d, setD] = useState<Draft>(() =>
    edit
      ? {
          type: (edit.type in QUESTION_TYPES ? edit.type : "MC") as QuestionType,
          stem: edit.stem,
          options: edit.options.length ? edit.options : Array(4).fill(""),
          answer: edit.type === "FILL" ? "" : edit.answer,
          fill: edit.type === "FILL" ? splitFill(edit.answer) : [],
          explanation: edit.explanation,
        }
      : emptyDraft("MC", 4),
  );
  // Yeni soruda şık sayısı hatırlanır (yüklendikten sonra uygula)
  const appliedCount = useRef(false);
  useEffect(() => {
    if (edit || appliedCount.current) return;
    appliedCount.current = true;
    setD((x) => (x.stem || x.options.some(Boolean) ? x : { ...x, options: Array(common.optionCount).fill("") }));
  }, [common.optionCount, edit]);

  const [image, setImage] = useState<File | null>(null);
  const [keepImage, setKeepImage] = useState(!!edit?.hasImage);
  const previewUrl = useMemo(() => (image ? URL.createObjectURL(image) : null), [image]);
  useEffect(() => () => { if (previewUrl) URL.revokeObjectURL(previewUrl); }, [previewUrl]);
  const imageSrc = previewUrl ?? (keepImage && edit ? `${API_ITEM(edit.id)}/image` : null);

  const [initialDraft] = useState(d);
  const unsaved = !!image || (edit
    ? JSON.stringify(d) !== JSON.stringify(initialDraft) || keepImage !== !!edit.hasImage
    : !!(d.stem.trim() || d.explanation.trim() || d.options.some((o) => o.trim()) || (d.type === "OPEN" && d.answer.trim())));
  useEffect(() => onUnsaved(unsaved), [unsaved, onUnsaved]);

  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<Msg | null>(null);
  const [saved, setSaved] = useState<{ type: string; text: string }[]>([]);
  const stemRef = useRef<HTMLTextAreaElement>(null);
  const optRefs = useRef<(HTMLInputElement | null)[]>([]);
  const fileRef = useRef<HTMLInputElement>(null);
  const [focusOpt, setFocusOpt] = useState<number | null>(null);
  useEffect(() => {
    if (focusOpt === null) return;
    optRefs.current[focusOpt]?.focus();
    setFocusOpt(null);
  }, [focusOpt]);

  const blanks = countBlanks(d.stem);
  const fill = Array.from({ length: blanks }, (_, i) => d.fill[i] ?? "");
  const set = (p: Partial<Draft>) => setD((x) => ({ ...x, ...p }));
  const setOption = (i: number, v: string) => set({ options: d.options.map((o, k) => (k === i ? v : o)) });

  async function attach(file: File | undefined | null) {
    if (!file) return;
    if (!file.type.startsWith("image/")) return setMsg({ ok: false, text: "Yalnızca resim eklenebilir (PNG, JPG, WEBP)." });
    try {
      setImage(await fitImage(file));
      setMsg(null);
    } catch {
      setMsg({ ok: false, text: "Bu görsel açılamadı. PNG ya da JPG deneyin." });
    }
  }

  function insertBlank() {
    const el = stemRef.current;
    const at = el ? el.selectionStart : d.stem.length;
    const end = el ? el.selectionEnd : at;
    const before = d.stem.slice(0, at);
    const pad = before && !/\s$/.test(before) ? " " : "";
    const stem = `${before}${pad}___ ${d.stem.slice(end).replace(/^\s+/, "")}`;
    set({ stem });
    el?.focus();
    const pos = before.length + pad.length + 4;
    requestAnimationFrame(() => el?.setSelectionRange(pos, pos));
  }

  function optionKey(i: number, e: React.KeyboardEvent<HTMLInputElement>) {
    if (e.key === "Enter" && !e.metaKey && !e.ctrlKey) {
      e.preventDefault();
      if (i < d.options.length - 1) setFocusOpt(i + 1);
      else if (d.options.length < MAX_OPTIONS) {
        set({ options: [...d.options, ""] });
        setFocusOpt(i + 1);
      }
    } else if (e.key === "Backspace" && !d.options[i] && d.options.length > 2) {
      e.preventDefault();
      const letter = OPTION_LETTERS[i];
      set({ options: d.options.filter((_, k) => k !== i), answer: d.answer === letter ? "" : d.answer && d.answer > letter ? OPTION_LETTERS[OPTION_LETTERS.indexOf(d.answer as never) - 1] : d.answer });
      setFocusOpt(Math.max(0, i - 1));
    }
  }

  /** Birden çok satır yapıştırılırsa şıklara dağıtılır ("A) " gibi önekler atılır). */
  function optionPaste(i: number, e: React.ClipboardEvent<HTMLInputElement>) {
    const t = e.clipboardData.getData("text/plain");
    const lines = t.split(/\r?\n/).map((l) => l.replace(/^\s*[A-Ea-e]\s*[).:\-]\s*/, "").trim()).filter(Boolean);
    if (lines.length < 2) return;
    e.preventDefault();
    const opts = [...d.options];
    lines.slice(0, MAX_OPTIONS - i).forEach((l, k) => (opts[i + k] = l));
    set({ options: opts.slice(0, MAX_OPTIONS) });
  }

  function stemPaste(e: React.ClipboardEvent<HTMLTextAreaElement>) {
    const file = [...e.clipboardData.files].find((f) => f.type.startsWith("image/"));
    if (file && !e.clipboardData.getData("text/plain").trim()) {
      e.preventDefault();
      attach(file);
    }
  }

  const answerValue = d.type === "FILL" ? fill : d.answer;
  const problem = blocking({ type: d.type, stem: d.stem, options: d.options, hasImage: !!imageSrc });
  const missingAnswer = d.type === "FILL" ? fill.some((x) => !x.trim()) : d.type !== "OPEN" && !d.answer;

  async function save(next: "new" | "back", confirmed = false) {
    if (!common.subject.trim()) return setMsg({ ok: false, text: "Önce dersi seçin." });
    if (problem) return setMsg({ ok: false, text: problem + "." });
    const meta: WrittenMeta = { type: d.type, stem: d.stem, options: d.type === "MC" ? trimOptions(d.options) : undefined, answer: d.type === "FILL" && fill.every((x) => !x.trim()) ? "" : answerValue, explanation: d.explanation, ...tagsOf(common) };
    setBusy(true);
    setMsg(null);
    const fd = new FormData();
    let r: Awaited<ReturnType<typeof send>>;
    if (edit) {
      fd.set("meta", JSON.stringify(meta));
      if (image) fd.set("image", image);
      else if (!keepImage && edit.hasImage) fd.set("removeImage", "1");
      r = await send(API_ITEM(edit.id), "PUT", fd);
    } else {
      fd.set("meta", JSON.stringify([meta]));
      if (image) fd.set("image_0", image);
      if (confirmed) fd.set("confirm", "1");
      r = await send(API_NEW, "POST", fd);
    }
    setBusy(false);
    // Havuzda aynısı var: kullanıcı karar verir (yine de kaydet / vazgeç)
    if (!r.ok && r.confirm) return setMsg({ ok: false, text: r.error, confirm: () => save(next, true) });
    if (!r.ok) return setMsg({ ok: false, text: r.error });
    if (edit) {
      onDone();
      router.push("/kurum/soru-havuzu");
      router.refresh();
      return;
    }
    if (d.type === "MC") setCommon({ optionCount: Math.max(2, trimOptions(d.options).length) });
    if (next === "back") {
      onDone();
      router.push(returnTo ?? "/kurum/soru-havuzu");
      return;
    }
    setSaved((l) => [{ type: d.type, text: stripEmphasis(d.stem.trim().split("\n")[0]).slice(0, 90) || "(görselli soru)" }, ...l]);
    setMsg({ ok: true, text: missingAnswer ? "Kaydedildi; cevabı girilmedi (havuzda “cevabı girilmemiş” listesinde)." : "Kaydedildi." });
    setD(emptyDraft(d.type, d.type === "MC" ? Math.max(2, trimOptions(d.options).length) : common.optionCount));
    setImage(null);
    if (fileRef.current) fileRef.current.value = "";
    requestAnimationFrame(() => stemRef.current?.focus());
  }

  const onKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) {
      e.preventDefault();
      if (!busy) save("new");
    }
  };

  const previewContent = { stem: d.stem, options: d.type === "MC" ? trimOptions(d.options) : undefined };

  return (
    <div className="grid gap-4 lg:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)]" onKeyDown={onKeyDown}>
      <section
        className="min-w-0"
        onDragOver={(e) => { if (e.dataTransfer.types.includes("Files")) e.preventDefault(); }}
        onDrop={(e) => { if (e.dataTransfer.files.length) { e.preventDefault(); attach(e.dataTransfer.files[0]); } }}
      >
        <div className="mb-2 flex flex-wrap gap-1" role="radiogroup" aria-label="Soru türü">
          {TYPE_ORDER.map((t) => (
            <button key={t} role="radio" aria-checked={d.type === t} onClick={() => set({ type: t, answer: t === d.type ? d.answer : "" })} className={`rounded-md px-3 py-1.5 text-sm ${d.type === t ? "bg-graphite font-semibold text-surface" : "ring-1 ring-rule hover:text-graphite"}`}>
              {QUESTION_TYPES[t].label}
            </button>
          ))}
        </div>
        <p className="mb-2 text-xs text-lead">{QUESTION_TYPES[d.type].hint}</p>

        <label className="block">
          <span className="label">{d.type === "TF" ? "Yargı" : "Soru"}</span>
          <textarea
            ref={stemRef}
            dir="auto"
            autoFocus={!edit}
            className="input min-h-28 resize-y leading-relaxed"
            rows={Math.min(14, Math.max(4, d.stem.split("\n").length + 1))}
            value={d.stem}
            onChange={(e) => {
              set({ stem: e.target.value });
              if (msg?.ok) setMsg(null);
            }}
            onPaste={stemPaste}
            placeholder={d.type === "FILL" ? "Ör. Günde beş vakit kılınan namazlardan ilki ___ namazıdır." : d.type === "TF" ? "Ör. Kur'an-ı Kerim 114 sureden oluşur." : "Soru metni. Ekran görüntüsünü buraya Ctrl+V ile yapıştırabilirsiniz."}
          />
        </label>

        <div className="mt-1.5 flex flex-wrap items-center gap-2 text-[13px]">
          {d.type === "FILL" && <button type="button" className="btn-secondary py-1" onClick={insertBlank}>+ Boşluk ekle</button>}
          <button type="button" className="btn-secondary py-1" onClick={() => fileRef.current?.click()}>{imageSrc ? "Görseli değiştir" : "+ Görsel / şekil ekle"}</button>
          <input ref={fileRef} type="file" accept="image/*" hidden onChange={(e) => attach(e.target.files?.[0])} />
          {imageSrc && (
            <button type="button" className="text-lead hover:text-red-700" onClick={() => { setImage(null); setKeepImage(false); if (fileRef.current) fileRef.current.value = ""; }}>
              Görseli kaldır
            </button>
          )}
          <span className="text-xs text-lead">Resmi soru kutusuna yapıştırabilir ya da sürükleyebilirsiniz.</span>
          <span className="text-xs text-lead">İki yıldız arası kalın basılır: **değildir**</span>
        </div>
        {imageSrc && (
          // eslint-disable-next-line @next/next/no-img-element -- yerel önizleme / kimlik doğrulamalı görsel
          <img src={imageSrc} alt="Eklenen görsel" className="mt-2 max-h-40 rounded ring-1 ring-rule" />
        )}

        {d.type === "MC" && (
          <fieldset className="mt-3">
            <legend className="label">Şıklar <span className="font-normal text-lead">— doğru şıkkın harfine tıklayın; Enter sonraki şık</span></legend>
            <ol className="space-y-1.5">
              {d.options.map((o, i) => {
                const l = OPTION_LETTERS[i];
                const on = d.answer === l;
                return (
                  <li key={i} className="flex items-center gap-2">
                    <button type="button" aria-pressed={on} aria-label={`${l} doğru cevap`} onClick={() => set({ answer: on ? "" : l })} className={`size-8 shrink-0 rounded-full border text-sm font-semibold ${on ? "border-emerald-700 bg-emerald-700 text-surface" : "border-ink/40 text-lead hover:border-graphite"}`}>
                      {l}
                    </button>
                    <input ref={(el) => { optRefs.current[i] = el; }} dir="auto" className="input" value={o} onChange={(e) => setOption(i, e.target.value)} onKeyDown={(e) => optionKey(i, e)} onPaste={(e) => optionPaste(i, e)} placeholder={`${l} şıkkı`} />
                    {d.options.length > 2 && (
                      <button type="button" aria-label={`${l} şıkkını sil`} className="px-1 text-lead hover:text-red-700" onClick={() => { set({ options: d.options.filter((_, k) => k !== i), answer: "" }); }}>✕</button>
                    )}
                  </li>
                );
              })}
            </ol>
            {d.options.length < MAX_OPTIONS && (
              <button type="button" className="mt-1.5 text-[13px] text-lead hover:text-graphite" onClick={() => { set({ options: [...d.options, ""] }); setFocusOpt(d.options.length); }}>
                + {OPTION_LETTERS[d.options.length]} şıkkı ekle
              </button>
            )}
          </fieldset>
        )}

        {d.type === "TF" && (
          <div className="mt-3">
            <span className="label">Doğru cevap</span>
            <div className="flex gap-2">
              {([["D", "Doğru"], ["Y", "Yanlış"]] as const).map(([v, l]) => (
                <button key={v} type="button" aria-pressed={d.answer === v} onClick={() => set({ answer: d.answer === v ? "" : v })} className={`rounded-md px-5 py-2 text-sm font-semibold ${d.answer === v ? "bg-emerald-700 text-surface" : "ring-1 ring-rule hover:ring-graphite"}`}>
                  {l}
                </button>
              ))}
            </div>
          </div>
        )}

        {d.type === "FILL" && (
          <div className="mt-3">
            <span className="label">Boşlukların cevabı</span>
            {blanks === 0 ? (
              <p className="text-sm text-lead">Soruya en az bir boşluk ekleyin (___ ya da “+ Boşluk ekle”).</p>
            ) : (
              <div className="grid gap-1.5 sm:grid-cols-2">
                {fill.map((v, i) => (
                  <label key={i} className="flex items-center gap-2 text-sm">
                    <span className="w-16 shrink-0 text-lead">{i + 1}. boşluk</span>
                    <input dir="auto" className="input" value={v} onChange={(e) => set({ fill: fill.map((x, k) => (k === i ? e.target.value : x)) })} />
                  </label>
                ))}
              </div>
            )}
          </div>
        )}

        {d.type === "OPEN" && (
          <label className="mt-3 block">
            <span className="label">Örnek cevap / puanlama notu <span className="font-normal text-lead">(isteğe bağlı)</span></span>
            <textarea dir="auto" className="input min-h-20" value={d.answer} onChange={(e) => set({ answer: e.target.value })} />
          </label>
        )}

        <label className="mt-3 block">
          <span className="label">Çözüm / açıklama <span className="font-normal text-lead">(isteğe bağlı; kitapçıkta “Çözümler” sayfasına basılır)</span></span>
          <textarea dir="auto" className="input min-h-16 resize-y" rows={Math.min(10, Math.max(2, d.explanation.split("\n").length + 1))} value={d.explanation} onChange={(e) => set({ explanation: e.target.value })} placeholder="Ör. 2x = 11 − 3 = 8, x = 4." />
        </label>

        <div className="mt-4 flex flex-wrap items-center gap-2">
          {edit ? (
            <>
              <button className="btn-primary" disabled={busy} onClick={() => save("back")}>{busy ? "Kaydediliyor…" : "Değişiklikleri kaydet"}</button>
              <Link href="/kurum/soru-havuzu" className="btn-secondary">Vazgeç</Link>
            </>
          ) : (
            <>
              <button className="btn-primary" disabled={busy} onClick={() => save("new")} title="Ctrl+Enter">{busy ? "Kaydediliyor…" : "Kaydet ve yenisini yaz"}</button>
              <button className="btn-secondary" disabled={busy} onClick={() => save("back")}>{returnTo ? "Kaydet ve denemeye dön" : "Kaydet ve havuza dön"}</button>
              <span className="text-xs text-lead">Ctrl+Enter ile de kaydedilir.</span>
            </>
          )}
        </div>
        {msg && <WriterMessage msg={msg} busy={busy} onCancel={() => setMsg(null)} />}
      </section>

      <section className="min-w-0 lg:sticky lg:top-4 lg:self-start">
        <h2 className="mb-1.5 card-title">Kâğıtta böyle görünür</h2>
        <div className="paper rounded-lg bg-white p-4 text-black ring-1 ring-rule">
          {d.stem.trim() || imageSrc || (d.type === "MC" && d.options.some(Boolean)) ? (
            <div className="flex gap-1.5">
              <b className="shrink-0 text-[14px]">1.</b>
              <div className="min-w-0 flex-1">
                <QuestionView type={d.type} content={previewContent} imageSrc={imageSrc} answer={d.type === "MC" || d.type === "TF" ? d.answer : undefined} print />
              </div>
            </div>
          ) : (
            <p className="text-sm text-lead">Yazdıkça burada görünür.</p>
          )}
        </div>
        {!edit && (d.type === "OPEN" || d.type === "FILL") && <p className="mt-1.5 text-xs text-lead">{QUESTION_TYPES[d.type].label} sorular optikle okunamaz; çalışma kağıdında kullanılır.</p>}
        {saved.length > 0 && (
          <div className="mt-4">
            <h3 className="mb-1 flex items-center card-title">
              Bu oturumda eklenenler ({saved.length})
              <Link href="/kurum/soru-havuzu" className="ml-auto text-[13px] font-normal text-lead hover:text-graphite">Havuzda gör ›</Link>
            </h3>
            <ol className="divide-y divide-rule/70 text-[13px]">
              {saved.slice(0, 8).map((s, i) => (
                <li key={saved.length - i} className="flex gap-2 py-1">
                  <span className="badge shrink-0 bg-mist text-lead">{QUESTION_TYPES[s.type as QuestionType]?.short}</span>
                  <span dir="auto" className="min-w-0 truncate">{s.text}</span>
                </li>
              ))}
            </ol>
          </div>
        )}
      </section>
    </div>
  );
}
