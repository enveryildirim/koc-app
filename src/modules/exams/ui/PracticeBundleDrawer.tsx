"use client";
import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import Drawer, { enterSubmits } from "@/shared/ui/Drawer";
import { send } from "@/shared/ui/request";
import { ymd } from "@/shared/date";
import { buildSubjectSections, examEligibilityIssues, type ExamEligibilityInfo } from "../practice";

export type PracticeQuestionInfo = ExamEligibilityInfo & { subject: string };

type BundleResult = {
  worksheet: { id: string; name: string };
  exam: { id: string; name: string };
};

type Mode = "split" | "same";

const summarizeSections = (secs: { name: string; items: string[] }[]) =>
  secs.map((s) => `${s.name} ${s.items.length}`).join(" · ");

/**
 * Yanlışlardan hem çalışma kağıdı hem tekrar denemesini tek işlemde oluşturan çekmece.
 */
export default function PracticeBundleDrawer({
  open,
  onClose,
  examName,
  student,
  courseId,
  selectedWrongs,
  selectedCandidates,
  allSelected,
  infoById,
}: {
  open: boolean;
  onClose: () => void;
  examName: string;
  student: string | null;
  courseId: string | null;
  selectedWrongs: string[];
  selectedCandidates: string[];
  allSelected: string[];
  infoById: Map<string, PracticeQuestionInfo>;
}) {
  const canSplit = selectedWrongs.length > 0 && selectedCandidates.length > 0;
  const baseName = `${examName}${student ? ` · ${student}` : ""}`;
  const defaultWorksheetName = `${baseName} · çalışma kağıdı`.slice(0, 120);
  const defaultExamName = `${baseName} · tekrar denemesi`.slice(0, 120);

  const [mode, setMode] = useState<Mode>(canSplit ? "split" : "same");
  const [date, setDate] = useState(ymd);
  const [worksheetName, setWorksheetName] = useState(defaultWorksheetName);
  const [examTitle, setExamTitle] = useState(defaultExamName);
  const [booklets, setBooklets] = useState(1);
  const [excludedFromExam, setExcludedFromExam] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<BundleResult | null>(null);

  useEffect(() => {
    if (!open) return;
    setMode(canSplit ? "split" : "same");
    setDate(ymd());
    setWorksheetName(defaultWorksheetName);
    setExamTitle(defaultExamName);
    setBooklets(1);
    setExcludedFromExam([]);
    setBusy(false);
    setError(null);
    setResult(null);
  }, [open, canSplit, defaultWorksheetName, defaultExamName]);

  const activeMode: Mode = canSplit ? mode : "same";
  const worksheetIds = activeMode === "split" ? selectedWrongs : allSelected;
  const rawExamIds = activeMode === "split" ? selectedCandidates : allSelected;
  const excludedSet = useMemo(() => new Set(excludedFromExam), [excludedFromExam]);
  const examIds = useMemo(() => rawExamIds.filter((id) => !excludedSet.has(id)), [rawExamIds, excludedSet]);

  const worksheetSections = useMemo(
    () => buildSubjectSections(worksheetIds, (id) => infoById.get(id)?.subject ?? ""),
    [worksheetIds, infoById],
  );
  const examSections = useMemo(
    () => buildSubjectSections(examIds, (id) => infoById.get(id)?.subject ?? ""),
    [examIds, infoById],
  );
  const issues = useMemo(
    () => examEligibilityIssues(examIds, (id) => infoById.get(id), "SERBEST"),
    [examIds, infoById],
  );

  function changeMode(next: Mode) {
    setMode(next);
    setExcludedFromExam([]);
    setError(null);
  }

  function excludeIneligible() {
    setExcludedFromExam((prev) => [...new Set([...prev, ...issues.map((i) => i.id)])]);
    setError(null);
  }

  async function submit() {
    if (!worksheetSections.length) return setError("Çalışma kağıdı için en az bir soru gerekli.");
    if (!examSections.length) return setError("Deneme için en az bir soru gerekli.");
    if (issues.length) return setError("Önce denemeye uygun olmayan soruları çıkarın.");
    const wsName = worksheetName.trim() || defaultWorksheetName;
    const exName = examTitle.trim() || defaultExamName;
    setBusy(true);
    setError(null);
    const res = await send<BundleResult>("/api/org/exams/from-bank/bundle", "POST", {
      date,
      courseId: courseId || null,
      worksheet: { name: wsName, sections: worksheetSections },
      exam: { name: exName, type: "SERBEST", booklets, sections: examSections },
    });
    setBusy(false);
    if (!res.ok) return setError(res.error);
    setResult(res.data);
  }

  const footer = result ? (
    <button type="button" className="btn-primary ml-auto" onClick={onClose}>Tamam</button>
  ) : (
    <>
      <button
        type="button"
        className="btn-primary"
        disabled={busy || !worksheetSections.length || !examSections.length || issues.length > 0}
        onClick={submit}
      >
        {busy ? "Oluşturuluyor…" : "İkisini birden oluştur"}
      </button>
      <button type="button" className="btn-secondary" disabled={busy} onClick={onClose}>Vazgeç</button>
    </>
  );

  return (
    <Drawer open={open} title="Çalışma kağıdı ve deneme oluştur" onClose={onClose} footer={footer} size="wide" initialFocus={result ? "close" : "field"}>
      {result ? (
        <div className="space-y-4">
          <div className="rounded-md bg-emerald-50 px-4 py-3 text-sm text-emerald-900">
            İki kayıt birlikte oluşturuldu. Öğrenciye kendiliğinden bir şey gitmez.
          </div>

          <div className="card space-y-2 p-4">
            <div className="text-xs font-semibold uppercase tracking-wide text-lead">Çalışma kağıdı</div>
            <div className="font-semibold text-graphite">{result.worksheet.name}</div>
            <div className="text-[13px] text-lead">{worksheetIds.length} soru · {summarizeSections(worksheetSections)}</div>
            <div className="flex flex-wrap gap-2 pt-1">
              <Link href={`/kurum/denemeler/${result.worksheet.id}/kitapcik`} className="btn-primary">Kitapçığı aç</Link>
              <Link href={`/kurum/denemeler/havuzdan?edit=${result.worksheet.id}`} className="btn-secondary">Düzenle</Link>
            </div>
          </div>

          <div className="card space-y-2 p-4">
            <div className="text-xs font-semibold uppercase tracking-wide text-lead">Tekrar denemesi</div>
            <div className="font-semibold text-graphite">{result.exam.name}</div>
            <div className="text-[13px] text-lead">{examIds.length} soru · {summarizeSections(examSections)}{booklets > 1 ? ` · ${booklets} kitapçık` : ""}</div>
            <div className="flex flex-wrap gap-2 pt-1">
              <Link href={`/kurum/denemeler/${result.exam.id}/kitapcik`} className="btn-primary">Kitapçığı aç</Link>
              <Link href={`/kurum/denemeler/${result.exam.id}`} className="btn-secondary">Denemeye git</Link>
              <Link href={`/kurum/denemeler/havuzdan?edit=${result.exam.id}`} className="btn-secondary">Düzenle</Link>
            </div>
          </div>
        </div>
      ) : (
        <div className="space-y-4" onKeyDown={enterSubmits(submit)}>
          <p className="text-[13px] text-lead">
            İki kayıt tek işlemde oluşturulur; birinde doğrulama hatası olursa hiçbiri kaydedilmez.
          </p>

          <div>
            <span className="label">Sorular nasıl dağıtılsın?</span>
            <div className="flex flex-col gap-2 sm:flex-row">
              <button
                type="button"
                disabled={!canSplit}
                onClick={() => changeMode("split")}
                className={`flex-1 rounded-md px-3 py-2 text-left text-sm ring-1 disabled:cursor-not-allowed disabled:opacity-50 ${activeMode === "split" ? "bg-graphite text-surface ring-graphite" : "ring-rule hover:bg-mist/40"}`}
              >
                <div className="font-semibold">Ayrı sorular</div>
                <div className={`text-xs ${activeMode === "split" ? "text-surface/80" : "text-lead"}`}>
                  Çalışma kağıdı ← yanlışlar ({selectedWrongs.length}) · Deneme ← öneriler ({selectedCandidates.length})
                </div>
              </button>
              <button
                type="button"
                onClick={() => changeMode("same")}
                className={`flex-1 rounded-md px-3 py-2 text-left text-sm ring-1 ${activeMode === "same" ? "bg-graphite text-surface ring-graphite" : "ring-rule hover:bg-mist/40"}`}
              >
                <div className="font-semibold">Aynı sorularla ikisi de</div>
                <div className={`text-xs ${activeMode === "same" ? "text-surface/80" : "text-lead"}`}>
                  Her iki kayıt da seçili {allSelected.length} soruyu kullanır
                </div>
              </button>
            </div>
            {!canSplit && (
              <p className="mt-1.5 text-xs text-lead">Ayrı dağıtım için hem sol sütundan (yanlışlar) hem sağ sütundan (havuz önerileri) soru seçin.</p>
            )}
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <label className="block">
              <span className="label">Tarih</span>
              <input type="date" className="input w-full" value={date} onChange={(e) => setDate(e.target.value)} />
            </label>
            <label className="block">
              <span className="label">Deneme kitapçık sayısı</span>
              <select className="input w-full" value={booklets} onChange={(e) => setBooklets(Number(e.target.value))}>
                <option value={1}>Tek kitapçık</option>
                <option value={2}>A, B</option>
                <option value={3}>A, B, C</option>
                <option value={4}>A, B, C, D</option>
              </select>
            </label>
          </div>

          <label className="block">
            <span className="label">Çalışma kağıdı adı</span>
            <input className="input w-full" maxLength={120} value={worksheetName} onChange={(e) => setWorksheetName(e.target.value)} placeholder={defaultWorksheetName} />
            <span className="mt-1 block text-xs text-lead">
              {worksheetIds.length} soru{worksheetSections.length ? ` · ${summarizeSections(worksheetSections)}` : ""} · puanlanmaz, tek kitapçık
            </span>
          </label>

          <label className="block">
            <span className="label">Tekrar denemesi adı</span>
            <input className="input w-full" maxLength={120} value={examTitle} onChange={(e) => setExamTitle(e.target.value)} placeholder={defaultExamName} />
            <span className="mt-1 block text-xs text-lead">
              {examIds.length} soru{examSections.length ? ` · ${summarizeSections(examSections)}` : ""} · serbest deneme
            </span>
          </label>

          {issues.length > 0 && (
            <div className="space-y-2 rounded-md border border-amber-300 bg-amber-50 p-3 text-[13px] text-amber-950">
              <div className="font-semibold">Denemeye uygun olmayan {issues.length} soru var</div>
              <ul className="list-disc space-y-0.5 pl-4 text-xs">
                {issues.slice(0, 8).map((i) => (
                  <li key={i.id}><b>{i.label}</b>: {i.reason}</li>
                ))}
                {issues.length > 8 && <li>ve {issues.length - 8} soru daha…</li>}
              </ul>
              <button type="button" className="btn-secondary py-1 text-xs" onClick={excludeIneligible}>
                Uygun olmayanları denemeden çıkar
              </button>
              <p className="text-xs text-amber-900/80">Çıkarılan sorular çalışma kağıdında kalır.</p>
            </div>
          )}

          {excludedFromExam.length > 0 && (
            <div className="flex items-center justify-between gap-2 rounded-md bg-mist/60 px-3 py-2 text-xs text-lead">
              <span>{excludedFromExam.length} soru denemeden çıkarıldı (çalışma kağıdında kalıyor).</span>
              <button type="button" className="font-semibold text-graphite underline" onClick={() => setExcludedFromExam([])}>Geri al</button>
            </div>
          )}

          {error && <div className="rounded-md bg-red-50 px-3 py-2 text-sm text-red-800">{error}</div>}
        </div>
      )}
    </Drawer>
  );
}
