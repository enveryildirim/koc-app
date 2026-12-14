"use client";
import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Copy } from "lucide-react";
import { levelKey } from "@/modules/catalog";
import { send } from "@/shared/ui/request";
import { CURRICULUM_COLUMNS, gradeLabel, parseCurriculumMarkdown, parseCurriculumTable, subjectKey } from "../index";
import { CURRICULUM_MARKDOWN_PROMPT } from "../internal/markdown-prompt";

function parseDelimited(text: string): string[][] {
  const lines = text.replace(/\r/g, "").split("\n").filter((l) => l.trim());
  const first = lines[0] ?? "";
  const delim = first.includes("\t") ? "\t" : first.split(";").length > first.split(",").length ? ";" : ",";
  return lines.map((l) => l.split(delim).map((c) => c.replace(/^"|"$/g, "").trim()));
}

/**
 * Excel, CSV veya Markdown müfredatını tarayıcıda okur, özet gösterir ve seçilen kipte kaydeder.
 * Panel sayfada açık gelir; müfredat varken başlıktaki "Aktar" menüsünden açılır, `closeHref` "Kapat" bağlantısıdır.
 */
export default function CurriculumImport({
  format = "excel",
  closeHref,
  courseNames = [],
  grades = [],
  existing = [],
}: {
  format?: "excel" | "markdown";
  closeHref?: string;
  courseNames?: string[];
  grades?: string[];
  /** Kurumda var olan setler: { subject, grade, topics } */
  existing?: { subject: string; grade: string; topics: number }[];
}) {
  const router = useRouter();
  const isMarkdown = format === "markdown";
  const initialMode = isMarkdown ? null : "replace";
  const [file, setFile] = useState("");
  const [markdown, setMarkdown] = useState("");
  const [parsed, setParsed] = useState<ReturnType<typeof parseCurriculumTable> | null>(null);
  const [mode, setMode] = useState<"replace" | "append" | null>(initialMode);
  const [reading, setReading] = useState(false);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [promptStatus, setPromptStatus] = useState<"idle" | "copied" | "manual">("idle");
  const disabled = busy || reading;

  async function copyPrompt() {
    try {
      await navigator.clipboard.writeText(CURRICULUM_MARKDOWN_PROMPT);
      setPromptStatus("copied");
    } catch {
      setPromptStatus("manual");
    }
  }

  function clearPreview() {
    setParsed(null);
    setMode(initialMode);
    setMsg(null);
  }

  async function onFile(f: File | undefined) {
    if (!f) return;
    clearPreview();
    setFile(f.name);
    setReading(true);
    try {
      if (isMarkdown) {
        setMarkdown("");
        const text = await f.text();
        setMarkdown(text);
        setParsed(parseCurriculumMarkdown(text));
        return;
      }
      let table: unknown[][];
      if (/\.xlsx$/i.test(f.name)) {
        const { default: readXlsxFile } = await import("read-excel-file");
        table = await readXlsxFile(f);
      } else if (/\.xls$/i.test(f.name)) {
        return setMsg({ ok: false, text: "Eski .xls biçimi desteklenmiyor. Dosyayı Excel'de .xlsx olarak kaydedip tekrar deneyin." });
      } else {
        table = parseDelimited(await f.text());
      }
      setParsed(parseCurriculumTable(table));
    } catch {
      setMsg({ ok: false, text: "Dosya okunamadı." });
    } finally {
      setReading(false);
    }
  }

  async function post(url: string, body?: unknown) {
    setBusy(true);
    setMsg(null);
    const r = await send<{ rows: number; sets: number }>(url, "POST", body);
    setBusy(false);
    if (!r.ok) {
      setMsg({ ok: false, text: r.error });
      return null;
    }
    router.refresh();
    return r.data;
  }

  async function importRows() {
    if (!parsed || !canImport) return;
    const r = await post("/api/org/curriculum/import", { rows: parsed.rows, mode: mode ?? "append" });
    if (r) {
      setMsg({ ok: true, text: `${r.rows} konu, ${r.sets} sete aktarıldı.` });
      setParsed(null);
      setFile("");
      setMarkdown("");
      setMode(initialMode);
    }
  }

  async function loadSample() {
    const r = await post("/api/org/curriculum/sample");
    if (r) setMsg({ ok: true, text: r.rows ? `Örnek müfredat yüklendi: ${r.sets} set, ${r.rows} konu.` : "Örnek setlerin hepsi zaten var." });
  }

  // Dosyadaki setlerin özeti ve bunlardan kurumda zaten var olanlar
  const setKey = (subject: string, grade: string) => `${subjectKey(subject)}\u0000${levelKey(grade)}`;
  const sets = new Map<string, { subject: string; grade: string; n: number }>();
  for (const r of parsed?.rows ?? []) {
    const k = setKey(r.subject, r.grade);
    sets.set(k, { subject: r.subject, grade: r.grade, n: (sets.get(k)?.n ?? 0) + 1 });
  }
  const setName = (s: { subject: string; grade: string }) => `${s.subject} · ${gradeLabel(s.grade)}`;
  const clashing = [...sets.values()].flatMap((s) => {
    const e = existing.find((x) => setKey(x.subject, x.grade) === setKey(s.subject, s.grade));
    return e ? [e] : [];
  });
  // Katalogda karşılığı olmayanlar (yazım farkı olabilir; şapka, büyük/küçük harf ve eş adlar aynı sayılır)
  const unknownSubjects = [...new Set((parsed?.rows ?? []).map((r) => r.subject))].filter((x) => !courseNames.some((c) => subjectKey(c) === subjectKey(x)));
  const unknownGrades = [...new Set((parsed?.rows ?? []).map((r) => r.grade))].filter((g) => !grades.some((grade) => levelKey(grade) === levelKey(g)));
  const invalidMarkdown = isMarkdown && !!parsed?.errors.length;
  const canImport = !disabled && !!parsed?.rows.length && !parsed.missing.length && !invalidMarkdown && (!!mode || !clashing.length);

  return (
    <div className="card mb-4 w-full px-4 py-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="card-title">{isMarkdown ? "Markdown’dan müfredat yükle" : "Excel’den müfredat yükle"}</h2>
        {closeHref && <Link href={closeHref} scroll={false} className="text-[13px] text-lead hover:text-graphite">Kapat</Link>}
      </div>
      {isMarkdown ? (
        <div className="mt-2">
          <label className="block">
            <span className="label">Markdown metni</span>
            <textarea
              className="input resize-y font-mono"
              rows={6}
              placeholder="# Matematik · 8. sınıf"
              value={markdown}
              disabled={disabled}
              aria-describedby="mufredat-markdown-yardim"
              onChange={(e) => {
                setMarkdown(e.target.value);
                setFile("");
                clearPreview();
              }}
            />
          </label>
          <p id="mufredat-markdown-yardim" className="mt-1 text-[13px] text-lead">
            Müfredat tablosunu ders ve seviye başlığıyla birlikte yapıştırın veya bir Markdown dosyası seçin.
          </p>
        </div>
      ) : <p className="mt-1 text-[13px] text-lead">
        Sütunlar: {CURRICULUM_COLUMNS.map((c) => (c.required ? <b key={c.key}>{c.label}</b> : c.label)).reduce<React.ReactNode[]>((a, x, i) => (i ? [...a, ", ", x] : [x]), [])}. Kalın
        olanlar zorunlu; ders ve sınıf boşsa üstteki satırınki kullanılır. Süre, konunun kaç ders haftası süreceğidir (tarih değil); boşsa 1 hafta
        sayılır, tarihleri yıllık plan verir. Bir dosyada birden çok ders ve sınıf olabilir.
      </p>}
      <div className="mt-3 flex flex-wrap items-center gap-2">
        {isMarkdown && (
          <button type="button" className="btn-secondary" disabled={disabled || !markdown.trim()} onClick={() => {
            clearPreview();
            setParsed(parseCurriculumMarkdown(markdown));
          }}>Önizle</button>
        )}
        <label className="btn-secondary cursor-pointer focus-within:ring-2 focus-within:ring-ink">
          {isMarkdown ? "Dosya seç (.md)" : "Dosya seç (.xlsx, .csv)"}
          <input type="file" accept={isMarkdown ? ".md,.markdown,text/markdown" : ".xlsx,.csv,.txt"} className="sr-only" disabled={disabled} onChange={(e) => {
            const selected = e.currentTarget.files?.[0];
            e.currentTarget.value = "";
            void onFile(selected);
          }} />
        </label>
        {isMarkdown && (
          <button type="button" className="btn-secondary" onClick={copyPrompt}>
            <Copy aria-hidden="true" className="size-4" />
            Yapay zekâ promptunu kopyala
          </button>
        )}
        {file && <span className="min-w-0 text-[13px] text-lead wrap-anywhere">{file}</span>}
        {!isMarkdown && (
          <button className="btn-secondary" disabled={disabled} onClick={loadSample} title="8. sınıf, 12. sınıf ve TYT için örnek setler">
            Örnek müfredatı yükle
          </button>
        )}
      </div>
      {isMarkdown && (
        <>
          <p role="status" className={promptStatus === "idle" ? "sr-only" : "mt-2 text-[13px] text-lead"}>
            {promptStatus === "copied" && "Prompt kopyalandı. Yapay zekâ sohbetine yapıştırıp müfredatınızı paylaşın. Dönen Markdown’u buraya yapıştırıp Önizle’ye basın."}
            {promptStatus === "manual" && "Panoya erişilemedi. Aşağıdaki promptu seçip kopyalayın."}
          </p>
          {promptStatus === "manual" && (
            <textarea
              aria-label="Müfredat dönüştürme promptu"
              className="input mt-2 resize-y font-mono text-xs"
              rows={6}
              readOnly
              value={CURRICULUM_MARKDOWN_PROMPT}
              onFocus={(event) => event.currentTarget.select()}
            />
          )}
        </>
      )}

      {parsed && (
        <div className="mt-3 rounded-md bg-paper p-3 text-sm">
          {parsed.missing.length > 0 ? (
            <p className="text-red-700">{isMarkdown ? "Markdown tablosunda" : "Dosyada"} şu sütunlar bulunamadı: {parsed.missing.join(", ")}.</p>
          ) : (
            <>
              {!invalidMarkdown && <p>
                <b>{parsed.rows.length}</b> konu okundu: {[...sets.values()].map((s) => `${setName(s)} (${s.n})`).join(", ") || "—"}
              </p>}
              {isMarkdown && !invalidMarkdown && parsed.rows.length > 0 && (
                <ul aria-label="Konu önizlemesi" className="mt-2 list-inside list-disc text-xs text-lead">
                  {parsed.rows.slice(0, 5).map((row, i) => <li key={i}>{row.topic} · {row.weeks} hf.</li>)}
                  {parsed.rows.length > 5 && <li>{parsed.rows.length - 5} konu daha</li>}
                </ul>
              )}
              {!invalidMarkdown && (unknownSubjects.length > 0 || unknownGrades.length > 0) && (
                <ul className="mt-1 text-xs text-amber-800">
                  {unknownSubjects.length > 0 && <li>Kataloğa eklenecek dersler: {unknownSubjects.join(", ")}.</li>}
                  {unknownGrades.length > 0 && <li>Kataloğa eklenecek seviyeler: {unknownGrades.map(gradeLabel).join(", ")}.</li>}
                </ul>
              )}
              {parsed.errors.length > 0 && (
                <ul className={`mt-1 text-xs ${invalidMarkdown ? "text-red-700" : "text-amber-800"}`}>
                  {parsed.errors.slice(0, 5).map((e) => <li key={e}>{e}</li>)}
                  {parsed.errors.length > 5 && <li>… ve {parsed.errors.length - 5} satır daha</li>}
                </ul>
              )}
              {!invalidMarkdown && clashing.length > 0 && (
                <fieldset disabled={disabled} className="mt-3 rounded-md bg-surface p-3 ring-1 ring-rule">
                  <legend className="px-1 text-[13px] font-semibold">
                    Var olan müfredatlar ({clashing.map((c) => `${setName(c)}, ${c.topics} konu`).join(" · ")})
                  </legend>
                  <label className="mt-1 flex items-start gap-2">
                    <input type="radio" name="curriculum-import-mode" className="mt-1" checked={mode === "replace"} onChange={() => setMode("replace")} />
                    <span>
                      <b>{isMarkdown ? "Metindekiyle değiştir" : "Dosyadakiyle değiştir"}</b>
                      <span className="block text-xs text-lead">
                        {isMarkdown ? "Metinde" : "Dosyada"} bulunmayan konular silinir.
                      </span>
                    </span>
                  </label>
                  <label className="mt-2 flex items-start gap-2">
                    <input type="radio" name="curriculum-import-mode" className="mt-1" checked={mode === "append"} onChange={() => setMode("append")} />
                    <span>
                      <b>Sonuna ekle</b>
                      <span className="block text-xs text-lead">{isMarkdown ? "Metindeki" : "Dosyadaki"} konular listenin sonuna eklenir. Aynı konu iki kez yazılabilir.</span>
                    </span>
                  </label>
                </fieldset>
              )}
              <div className="mt-2 flex flex-wrap items-center gap-3">
                <span className="text-xs text-lead">
                  {invalidMarkdown ? "İçe aktarmak için metindeki hataları düzeltin." : clashing.length < sets.size && `${clashing.length ? "Diğer setler" : "Listelenen konular"} yeni müfredat olarak eklenir.`}
                </span>
                <button className="btn-primary ml-auto" disabled={!canImport} onClick={importRows}>
                  {busy ? "Aktarılıyor…" : "İçe aktar"}
                </button>
              </div>
            </>
          )}
        </div>
      )}
      {msg && <p role={msg.ok ? "status" : "alert"} className={`mt-2 text-sm ${msg.ok ? "text-emerald-700" : "text-red-700"}`}>{msg.text}</p>}
    </div>
  );
}
