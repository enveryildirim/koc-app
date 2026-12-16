"use client";

import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { QUESTION_OPTIONS, TRANSFER_MAX_MB, TRANSFER_PARTS, TRANSFER_TEMPLATES, type TransferReport, type TransferTemplateKey } from "../index";

/** Yönetim paneli → seçili kurum: paketi indirme (dışa aktar) ve paket yükleme (önizle → uygula). */
type Stage =
  | { kind: "idle" }
  | { kind: "sending"; apply: boolean; percent: number }
  | { kind: "preview"; report: TransferReport }
  | { kind: "done"; report: TransferReport }
  | { kind: "error"; message: string };

/** Paketi yükleme yüzdesini bildirerek gönderir (fetch yüzde vermez). Hata iletisi sunucunun ya da anlaşılır bir karşılığı. */
function postWithProgress(url: string, body: FormData, onProgress: (percent: number) => void) {
  return new Promise<{ ok: true; data: TransferReport } | { ok: false; error: string }>((resolve) => {
    const xhr = new XMLHttpRequest();
    xhr.open("POST", url);
    xhr.upload.onprogress = (e) => e.lengthComputable && onProgress(Math.round((e.loaded / e.total) * 100));
    xhr.onerror = () => resolve({ ok: false, error: "Bağlantı koptu; paket sunucuya ulaşmadı. İnternet bağlantınızı kontrol edip yeniden deneyin." });
    xhr.onload = () => {
      let data: Record<string, unknown> = {};
      try {
        data = JSON.parse(xhr.responseText);
      } catch {}
      if (xhr.status >= 200 && xhr.status < 300) return resolve({ ok: true, data: data as unknown as TransferReport });
      if (typeof data.error === "string" && data.error) return resolve({ ok: false, error: data.error });
      if (xhr.status === 413) return resolve({ ok: false, error: "Sunucu bu büyüklükte dosyayı kabul etmedi. Paketi kaynak PDF'leri olmadan yeniden indirip deneyin." });
      if (xhr.status === 504 || xhr.status === 502) return resolve({ ok: false, error: "Sunucu zamanında yanıt vermedi. Birkaç dakika sonra kurumun içeriğine bakın; eklenmediyse yeniden deneyin." });
      resolve({ ok: false, error: `Paket işlenemedi (sunucu yanıtı ${xhr.status}). Yeniden deneyin.` });
    };
    xhr.send(body);
  });
}

function formatSize(bytes: number) {
  return bytes >= 1024 * 1024 ? `${(bytes / 1024 / 1024).toLocaleString("tr-TR", { maximumFractionDigits: 1 })} MB` : `${Math.max(1, Math.round(bytes / 1024))} KB`;
}

const TEMPLATE_KEYS = Object.keys(TRANSFER_TEMPLATES) as TransferTemplateKey[];

/**
 * Yönetim paneli → seçili kurum: paketi indirme (dışa aktar), paket ya da hazır şablon yükleme (seç → önizleme → ekle → sonuç).
 * `recommended`: birimin türüne önerilen şablon (kurum deneyiminden; listede önce gelir).
 */
export default function InstitutionTransfer({ institution, recommended }: { institution: { id: string; name: string }; recommended?: TransferTemplateKey }) {
  const router = useRouter();
  const fileRef = useRef<HTMLInputElement>(null);
  const [questions, setQuestions] = useState(true);
  const [classes, setClasses] = useState(false);
  const [plans, setPlans] = useState(false);
  const [holidays, setHolidays] = useState(false);
  const [file, setFile] = useState<File | null>(null);
  /** Önizlenen / eklenen hazır şablon (dosya yerine) */
  const [template, setTemplate] = useState<TransferTemplateKey | null>(null);
  const templateKeys = recommended ? [recommended, ...TEMPLATE_KEYS.filter((k) => k !== recommended)] : TEMPLATE_KEYS;
  const [templateChoice, setTemplateChoice] = useState<TransferTemplateKey>(templateKeys[0]);
  const [stage, setStage] = useState<Stage>({ kind: "idle" });
  const [dragging, setDragging] = useState(false);
  /** Sınıfların ekleneceği eğitim yılı; boş = sunucunun varsayılan seçimi */
  const [yearId, setYearId] = useState("");
  const base = `/api/admin/institutions/${institution.id}`;
  const sending = stage.kind === "sending";

  async function upload(target: File, apply: boolean, year = yearId) {
    if (target.size > TRANSFER_MAX_MB * 1024 * 1024) return setStage({ kind: "error", message: `Paket en fazla ${TRANSFER_MAX_MB} MB olabilir; bu dosya ${formatSize(target.size)}.` });
    const body = new FormData();
    body.set("file", target);
    if (apply) body.set("apply", "1");
    if (year) body.set("yearId", year);
    setStage({ kind: "sending", apply, percent: 0 });
    const r = await postWithProgress(`${base}/import`, body, (percent) => setStage({ kind: "sending", apply, percent }));
    if (!r.ok) return setStage({ kind: "error", message: r.error });
    setYearId(r.data.years?.selected ?? "");
    setStage({ kind: apply ? "done" : "preview", report: r.data });
    if (apply) router.refresh();
  }

  /** Hazır şablon: paketle aynı önizleme ve ekleme; sınıf ya da dosya içermez. */
  async function sendTemplate(key: TransferTemplateKey, apply: boolean) {
    setStage({ kind: "sending", apply, percent: 100 });
    const res = await fetch(`${base}/template`, {
      method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ template: key, apply }),
    }).catch(() => null);
    const data = await res?.json().catch(() => ({})) as (TransferReport & { error?: string }) | undefined;
    if (!res?.ok || !data) return setStage({ kind: "error", message: data?.error || "Şablon eklenemedi. Yeniden deneyin." });
    setStage({ kind: apply ? "done" : "preview", report: data });
    if (apply) router.refresh();
  }

  function previewTemplate() {
    if (sending) return;
    setFile(null);
    setTemplate(templateChoice);
    void sendTemplate(templateChoice, false);
  }

  /** Dosya seçilince önizleme kendiliğinden başlar; onaylanmadan hiçbir şey eklenmez. */
  function pick(next: File | undefined) {
    if (!next || sending) return;
    if (!/\.zip$/i.test(next.name)) return setStage({ kind: "error", message: "Paket .zip dosyası olmalı (Dışa aktar'dan indirilen dosya)." });
    setFile(next);
    setTemplate(null);
    setYearId("");
    void upload(next, false, "");
  }

  function reset() {
    setFile(null);
    setTemplate(null);
    setYearId("");
    setStage({ kind: "idle" });
    if (fileRef.current) fileRef.current.value = "";
  }

  const report = stage.kind === "preview" || stage.kind === "done" ? stage.report : undefined;
  const nothingNew = report?.rows.every((r) => !r.created) ?? false;
  const chosen = file !== null || template !== null;
  const step = stage.kind === "done" || (stage.kind === "sending" && stage.apply) ? 3 : chosen ? 2 : 1;
  /** Önizlemedeki içeriği ekler (paket ya da şablon). */
  const applyChosen = () => (template ? sendTemplate(template, true) : file && upload(file, true));

  return (
    <section className="mt-8 border-t border-rule pt-6" aria-labelledby="transfer-title">
      <h3 id="transfer-title" className="font-semibold">Kurum taşıma</h3>
      <p className="mt-1 text-sm text-lead">
        Ders yapısını ve içeriği paket olarak indirin ya da başka bir kurumdan (bu ya da başka bir ortamdan) alınan paketi bu kuruma ekleyin.
        Öğrenci, öğretmen ve sonuçlar pakete girmez.
      </p>
      <div className="mt-4 grid gap-6 md:grid-cols-2">
        <form method="get" action={`${base}/export`} className="space-y-2">
          <h4 className="text-sm font-semibold">Dışa aktar</h4>
          <p className="text-xs text-lead">Ders ve düzey kataloğu her pakette bulunur.</p>
          <Check name="curriculum" label={TRANSFER_PARTS.curriculum} defaultChecked />
          <Check name="questions" label={TRANSFER_PARTS.questions} checked={questions} onChange={setQuestions} />
          <div className="space-y-2 pl-6">
            <Check name="archived" label={QUESTION_OPTIONS.archived} disabled={!questions} />
            <Check name="sources" label={QUESTION_OPTIONS.sources} disabled={!questions} hint="Yeniden kesim için gerekir; paketi büyütür." />
          </div>
          <Check name="classes" label={TRANSFER_PARTS.classes} hint="Etkin eğitim yılının sınıfları ve dersleri; öğrenci ve öğretmen olmadan."
            checked={classes} onChange={setClasses} />
          <div className="pl-6">
            <Check name="plans" label={TRANSFER_PARTS.plans} disabled={!classes} hint="Konu listesi; haftalar hedef yıla göre yeniden dağıtılır, işlendi bilgisi gelmez."
              checked={plans} onChange={(v) => { setPlans(v); if (v) setHolidays(true); }} />
          </div>
          <Check name="holidays" label={TRANSFER_PARTS.holidays} checked={holidays} onChange={setHolidays}
            hint={`Kurum geneli tatiller, etkin yılın başından itibaren.${plans && classes && !holidays ? " Planların haftaları tatillere göre dağıtılır; tatilsiz planlar erken biter." : ""}`} />
          <Check name="rubrics" label={TRANSFER_PARTS.rubrics} />
          <button className="btn-primary">Paketi indir</button>
        </form>

        <div className="min-w-0 space-y-3">
          <h4 className="text-sm font-semibold">İçe aktar</h4>
          <ol className="flex flex-wrap gap-x-4 gap-y-1 text-xs" aria-label="Adımlar">
            {["Paket ya da şablon seçin", "Kontrol edin", "Ekleyin"].map((label, i) => (
              <li key={label} aria-current={step === i + 1 ? "step" : undefined}
                className={step === i + 1 ? "font-semibold text-graphite" : step > i + 1 ? "text-lead line-through decoration-rule" : "text-lead"}>
                {i + 1}. {label}
              </li>
            ))}
          </ol>
          <input ref={fileRef} type="file" accept=".zip,application/zip" className="sr-only" tabIndex={-1} aria-hidden="true"
            onChange={(e) => pick(e.target.files?.[0])} />

          {!chosen && (
            <div className="space-y-2 rounded-lg px-3 py-3 ring-1 ring-rule">
              <label className="block text-sm font-semibold">
                Hazır şablon
                <select className="input mt-1 w-full font-normal" value={templateChoice} onChange={(e) => setTemplateChoice(e.target.value as TransferTemplateKey)}>
                  {templateKeys.map((k) => (
                    <option key={k} value={k}>{TRANSFER_TEMPLATES[k].name}{k === recommended ? " (bu birimin türü)" : ""}</option>
                  ))}
                </select>
              </label>
              <p className="text-xs text-lead">
                {TRANSFER_TEMPLATES[templateChoice].description} {TRANSFER_TEMPLATES[templateChoice].subjects.length} ders, {TRANSFER_TEMPLATES[templateChoice].levels.length} düzey; birimde olanlar atlanır.
              </p>
              <button type="button" className="btn-secondary" onClick={previewTemplate}>Şablonu önizle</button>
            </div>
          )}

          {!chosen ? (
            <button
              type="button"
              onClick={() => fileRef.current?.click()}
              onDragOver={(e) => { e.preventDefault(); setDragging(true); }}
              onDragLeave={() => setDragging(false)}
              onDrop={(e) => { e.preventDefault(); setDragging(false); pick(e.dataTransfer.files[0]); }}
              className={`flex w-full flex-col items-center gap-1 rounded-lg border border-dashed px-4 py-6 text-center text-sm ${dragging ? "border-graphite bg-paper" : "border-rule hover:border-graphite/50"}`}
            >
              <span className="font-semibold">Paket seçin</span>
              <span className="text-xs text-lead">ya da .zip dosyasını buraya sürükleyin. İçeriği önce gösterilir; onaylamadan hiçbir şey eklenmez.</span>
            </button>
          ) : (
            <div className="flex items-center gap-3 rounded-lg bg-paper px-3 py-2 ring-1 ring-rule">
              <span className="min-w-0 flex-1">
                {template ? (
                  <>
                    <span className="block truncate text-sm font-medium">{TRANSFER_TEMPLATES[template].name}</span>
                    <span className="text-xs text-lead">Hazır şablon</span>
                  </>
                ) : file && (
                  <>
                    <span className="block truncate text-sm font-medium" title={file.name}>{file.name}</span>
                    <span className="text-xs text-lead">{formatSize(file.size)}</span>
                  </>
                )}
              </span>
              {!sending && stage.kind !== "done" && <button type="button" className="text-xs text-lead underline hover:text-graphite" onClick={reset}>{template ? "Başka seçim" : "Başka dosya"}</button>}
            </div>
          )}

          {stage.kind === "sending" && (
            <div role="status" className="space-y-1.5">
              <div className="h-1.5 overflow-hidden rounded-full bg-mist" aria-hidden="true">
                <div className={`h-full rounded-full bg-graphite transition-[width] ${stage.percent >= 100 ? "w-full animate-pulse" : ""}`}
                  style={stage.percent < 100 ? { width: `${stage.percent}%` } : undefined} />
              </div>
              <p className="text-sm text-lead">
                {stage.percent < 100
                  ? `Yükleniyor… %${stage.percent}`
                  : stage.apply ? `${institution.name} kurumuna ekleniyor… Büyük paketlerde bir dakika sürebilir.` : template ? "Şablon inceleniyor…" : "Paket inceleniyor…"}
              </p>
            </div>
          )}

          {stage.kind === "error" && (
            <div role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-800 ring-1 ring-red-200 dark:bg-red-950/40 dark:text-red-200 dark:ring-red-900">
              <p>{stage.message}</p>
              <div className="mt-2 flex gap-3">
                {(file || template) && <button type="button" className="font-semibold underline" onClick={() => (template ? sendTemplate(template, false) : file && upload(file, false, ""))}>Yeniden dene</button>}
                <button type="button" className="underline" onClick={reset}>{template ? "Başka seçim" : "Başka dosya seç"}</button>
              </div>
            </div>
          )}

          {report && (
            <div role="status" className="space-y-3">
              {stage.kind === "done" ? (
                <p className="rounded-lg bg-emerald-50 px-3 py-2 text-sm text-emerald-900 ring-1 ring-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-200 dark:ring-emerald-900">
                  <b>Eklendi.</b> {template ? "Şablondaki" : "Paketteki"} kayıtlar artık {institution.name} kurumunda; kurum panelinden görebilirsiniz.
                </p>
              ) : (
                <p className="text-sm"><b>Önizleme.</b> <span className="text-lead">Henüz hiçbir şey eklenmedi.</span></p>
              )}
              <p className="text-xs text-lead">
                Kaynak: {report.source.institution}{template ? "" : <>, {new Date(report.source.exportedAt).toLocaleString("tr-TR", { dateStyle: "medium", timeStyle: "short" })}</>}
              </p>
              {report.years && stage.kind === "preview" && file && (
                report.years.options.length ? (
                  <label className="block text-sm">
                    Sınıflar hangi eğitim yılına eklensin?
                    <select className="input mt-1 w-full" value={yearId} disabled={sending}
                      onChange={(e) => { setYearId(e.target.value); void upload(file, false, e.target.value); }}>
                      {report.years.options.map((o) => <option key={o.id} value={o.id}>{o.label}</option>)}
                    </select>
                  </label>
                ) : <p className="text-sm text-lead">Kurumda eğitim yılı yok; sınıflar yılsız açılır.</p>
              )}
              <table className="w-full text-sm">
                <thead className="text-left text-xs text-lead">
                  <tr>
                    <th className="py-1.5 pr-3 font-medium">Kısım</th>
                    <th className="py-1.5 pr-3 text-right font-medium">{stage.kind === "done" ? "Eklendi" : "Eklenecek"}</th>
                    <th className="py-1.5 text-right font-medium">{stage.kind === "done" ? "Zaten vardı" : "Zaten var"}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-rule/70">
                  {report.rows.map((r) => (
                    <tr key={r.label}>
                      <td className="py-1.5 pr-3">{r.label}{r.note && <span className="block text-xs text-amber-700">{r.note}</span>}</td>
                      <td className="py-1.5 pr-3 text-right tabular-nums">{r.created}</td>
                      <td className="py-1.5 text-right tabular-nums text-lead">{r.skipped}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              {stage.kind === "preview" && chosen && (
                nothingNew ? (
                  <p className="text-sm text-lead">{template ? "Şablondaki" : "Paketteki"} her şey bu kurumda zaten var; eklenecek yeni kayıt yok.</p>
                ) : (
                  <div className="flex flex-wrap gap-2">
                    <button type="button" className="btn-primary" onClick={() => void applyChosen()}>{institution.name} kurumuna ekle</button>
                    <button type="button" className="btn-secondary" onClick={reset}>Vazgeç</button>
                  </div>
                )
              )}
              {stage.kind === "done" && <button type="button" className="btn-secondary" onClick={reset}>Başka paket ya da şablon</button>}
            </div>
          )}
        </div>
      </div>
    </section>
  );
}

function Check({ name, label, hint, defaultChecked, checked, onChange, disabled }: {
  name: string; label: string; hint?: string; defaultChecked?: boolean; checked?: boolean; onChange?: (v: boolean) => void; disabled?: boolean;
}) {
  return (
    <label className={`flex items-start gap-2 text-sm ${disabled ? "opacity-50" : ""}`}>
      <input type="checkbox" name={name} value="1" className="mt-0.5 h-4 w-4 accent-graphite" disabled={disabled}
        defaultChecked={defaultChecked} checked={checked} onChange={onChange ? (e) => onChange(e.target.checked) : undefined} />
      <span>{label}{hint && <span className="block text-xs text-lead">{hint}</span>}</span>
    </label>
  );
}
