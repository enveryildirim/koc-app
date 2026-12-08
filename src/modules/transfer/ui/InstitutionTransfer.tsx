"use client";

import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { send } from "@/shared/ui/request";
import { QUESTION_OPTIONS, TRANSFER_MAX_MB, TRANSFER_PARTS, type TransferReport } from "../index";

/** Yönetim paneli → seçili kurum: paketi indirme (dışa aktar) ve paket yükleme (önizle → uygula). */
export default function InstitutionTransfer({ institution }: { institution: { id: string; name: string } }) {
  const router = useRouter();
  const fileRef = useRef<HTMLInputElement>(null);
  const [questions, setQuestions] = useState(true);
  const [classes, setClasses] = useState(false);
  const [plans, setPlans] = useState(false);
  const [holidays, setHolidays] = useState(false);
  const [busy, setBusy] = useState<"" | "preview" | "apply">("");
  const [error, setError] = useState("");
  const [report, setReport] = useState<TransferReport>();
  /** Sınıfların ekleneceği eğitim yılı; boş = sunucunun varsayılan seçimi */
  const [yearId, setYearId] = useState("");
  const base = `/api/admin/institutions/${institution.id}`;

  async function upload(apply: boolean, year = yearId) {
    const file = fileRef.current?.files?.[0];
    if (!file) return setError("Paket dosyasını seçin.");
    if (file.size > TRANSFER_MAX_MB * 1024 * 1024) return setError(`Paket en fazla ${TRANSFER_MAX_MB} MB olabilir.`);
    const body = new FormData();
    body.set("file", file);
    if (apply) body.set("apply", "1");
    if (year) body.set("yearId", year);
    setBusy(apply ? "apply" : "preview");
    setError("");
    const r = await send<TransferReport>(`${base}/import`, "POST", body);
    setBusy("");
    if (!r.ok) {
      setReport(undefined);
      return setError(r.error);
    }
    setReport(r.data);
    setYearId(r.data.years?.selected ?? "");
    if (apply) {
      if (fileRef.current) fileRef.current.value = "";
      router.refresh();
    }
  }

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

        <div className="space-y-2">
          <h4 className="text-sm font-semibold">İçe aktar</h4>
          <p className="text-xs text-lead">
            Paketteki kayıtlar <b>{institution.name}</b> kurumuna eklenir. Var olan kayıtlar silinmez ya da değişmez; aynısı olanlar atlanır.
          </p>
          <input ref={fileRef} type="file" accept=".zip,application/zip" className="block w-full text-sm" aria-label="Paket dosyası"
            onChange={() => { setReport(undefined); setError(""); setYearId(""); }} />
          <button type="button" className="btn-secondary" disabled={!!busy} onClick={() => upload(false)}>
            {busy === "preview" ? "Paket okunuyor…" : "Önizle"}
          </button>
        </div>
      </div>

      {error && <p role="alert" className="mt-4 text-sm text-red-700">{error}</p>}
      {report && (
        <div className="mt-4" role="status">
          <p className="text-sm">
            {report.applied ? <b>Paket eklendi.</b> : <b>Önizleme: henüz hiçbir şey eklenmedi.</b>}{" "}
            <span className="text-lead">Kaynak: {report.source.institution}, {new Date(report.source.exportedAt).toLocaleString("tr-TR", { dateStyle: "medium", timeStyle: "short" })}</span>
          </p>
          {report.years && !report.applied && (
            report.years.options.length ? (
              <label className="mt-3 block max-w-xl text-sm">
                Sınıflar hangi eğitim yılına eklensin?
                <select className="input mt-1 w-full" value={yearId} disabled={!!busy}
                  onChange={(e) => { setYearId(e.target.value); void upload(false, e.target.value); }}>
                  {report.years.options.map((o) => <option key={o.id} value={o.id}>{o.label}</option>)}
                </select>
              </label>
            ) : <p className="mt-3 text-sm text-lead">Kurumda eğitim yılı yok; sınıflar yılsız açılır.</p>
          )}
          <table className="mt-2 w-full max-w-xl text-sm">
            <thead className="text-left text-xs text-lead">
              <tr>
                <th className="py-1.5 pr-3 font-medium">Kısım</th>
                <th className="py-1.5 pr-3 text-right font-medium">{report.applied ? "Eklendi" : "Eklenecek"}</th>
                <th className="py-1.5 text-right font-medium">{report.applied ? "Zaten vardı" : "Zaten var"}</th>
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
          {!report.applied && (
            <div className="mt-3 flex flex-wrap gap-2">
              <button type="button" className="btn-primary" disabled={!!busy || report.rows.every((r) => !r.created)} onClick={() => upload(true)}>
                {busy === "apply" ? "Ekleniyor…" : "Uygula"}
              </button>
              <button type="button" className="btn-secondary" disabled={!!busy} onClick={() => setReport(undefined)}>Vazgeç</button>
              {report.rows.every((r) => !r.created) && <p className="self-center text-sm text-lead">Eklenecek yeni kayıt yok.</p>}
            </div>
          )}
        </div>
      )}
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
