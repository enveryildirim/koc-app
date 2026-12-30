"use client";
import { useState } from "react";
import { send } from "@/shared/ui/request";
import {
  REPORT_ACCENT_KEYS,
  REPORT_ACCENTS,
  REPORT_BLOCK_LABELS,
  REPORT_BLOCKS,
  REPORT_THEME_META,
  REPORT_THEMES,
  type ReportBlockKey,
  type ReportCardDesign,
  type TermReportSelection,
} from "../../term-report";
import type { TermReport } from "../../internal/term-report";
import TermReportCard from "./TermReportCard";

/** Birimin açık yeteneklerine göre görünürlük ayarlarında gösterilecek bloklar. */
function relevantBlocks(caps: TermReport["capabilities"]): ReportBlockKey[] {
  return REPORT_BLOCKS.filter((b) => {
    if (b === "exams") return caps.commonExams;
    if (b === "aol") return caps.readiness || caps.periodCourses;
    if (b === "written" || b === "oral") return caps.assessments;
    if (b === "school") return caps.schoolRecords;
    if (b === "attendance") return caps.attendance;
    if (b === "homework") return caps.homework;
    if (b === "memorization") return caps.memorization;
    return true;
  });
}

export default function ReportCardStudio({
  report,
  defaultTitle,
  canEditDesign,
}: {
  report: TermReport;
  defaultTitle: string;
  canEditDesign: boolean;
}) {
  const [design, setDesign] = useState<ReportCardDesign>(report.design);
  const [selection, setSelection] = useState<TermReportSelection>(report.selection);
  const [studentId, setStudentId] = useState<string>(report.students[0]?.id ?? "");
  const [saving, setSaving] = useState(false);
  const [logoBusy, setLogoBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const flash = (msg: string) => {
    setNotice(msg);
    setTimeout(() => setNotice(""), 2500);
  };

  const allowedBlocks = relevantBlocks(report.capabilities);
  // Sıralama listesi: önce mevcut design.blocks'taki izinli bloklar, ardından henüz listede olmayan izinli bloklar
  const orderedBlocks = [
    ...design.blocks.filter((b) => allowedBlocks.includes(b)),
    ...allowedBlocks.filter((b) => !design.blocks.includes(b)),
  ];

  const toggleBlock = (key: ReportBlockKey) => {
    if (!canEditDesign) return;
    setDesign((d) => {
      const enabled = d.blocks.includes(key);
      if (enabled) return { ...d, blocks: d.blocks.filter((b) => b !== key) };
      return { ...d, blocks: [...d.blocks, key] };
    });
  };

  const moveBlock = (key: ReportBlockKey, dir: -1 | 1) => {
    if (!canEditDesign) return;
    const idx = orderedBlocks.indexOf(key);
    const target = idx + dir;
    if (idx < 0 || target < 0 || target >= orderedBlocks.length) return;
    const swapped = [...orderedBlocks];
    [swapped[idx], swapped[target]] = [swapped[target], swapped[idx]];
    setDesign((d) => {
      const activeSet = new Set(d.blocks);
      return { ...d, blocks: swapped.filter((b) => activeSet.has(b)) };
    });
  };

  const toggleListFilter = (current: string[] | null, all: string[], id: string): string[] | null => {
    const base = current === null ? all : current;
    const next = base.includes(id) ? base.filter((x) => x !== id) : [...base, id];
    return next.length === all.length ? null : next;
  };

  async function saveAll() {
    setSaving(true);
    setError("");
    if (canEditDesign) {
      const r1 = await send("/api/org/term-reports/design", "PUT", {
        theme: design.theme,
        accent: design.accent,
        title: design.title,
        subtitle: design.subtitle,
        intro: design.intro,
        blocks: design.blocks,
        writtenMode: design.writtenMode,
        showInstitutionAvg: design.showInstitutionAvg,
        signatures: design.signatures.map((s) => s.trim()).filter(Boolean),
      });
      if (!r1.ok) {
        setSaving(false);
        setError(r1.error);
        return;
      }
      setDesign(r1.data as ReportCardDesign);
    }
    const r2 = await send("/api/org/term-reports/selection", "PUT", {
      termId: report.term.id,
      examIds: selection.examIds,
      assessmentTitles: selection.assessmentTitles,
      commentKeys: selection.commentKeys,
    });
    setSaving(false);
    if (!r2.ok) {
      setError(r2.error);
      return;
    }
    setSelection(r2.data as TermReportSelection);
    flash("Karne tasarımı ve içerik seçimleri kaydedildi.");
  }

  async function handleLogoUpload(file: File | null) {
    if (!file || !canEditDesign) return;
    setLogoBusy(true);
    setError("");
    const fd = new FormData();
    fd.set("file", file);
    const r = await send("/api/org/term-reports/logo", "POST", fd);
    setLogoBusy(false);
    if (!r.ok) {
      setError(r.error);
      return;
    }
    const { logoKey } = r.data as { logoKey: string };
    setDesign((d) => ({ ...d, logoKey }));
    flash("Logo yüklendi.");
  }

  async function handleLogoRemove() {
    if (!canEditDesign) return;
    setLogoBusy(true);
    setError("");
    const r = await send("/api/org/term-reports/logo", "DELETE");
    setLogoBusy(false);
    if (!r.ok) {
      setError(r.error);
      return;
    }
    setDesign((d) => ({ ...d, logoKey: "" }));
    flash("Logo kaldırıldı.");
  }

  const previewStudent = report.students.find((s) => s.id === studentId) ?? report.students[0];
  const allExamIds = report.available.exams.map((e) => e.id);
  const allTitleNames = report.available.assessmentTitles.map((t) => t.title);
  const allCommentKeys = report.available.commentSources.map((c) => c.key);

  return (
    <div className="grid gap-5 lg:grid-cols-[minmax(330px,420px)_1fr]">
      {/* Sol: Ayarlar */}
      <div className="space-y-4">
        {error && <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700 ring-1 ring-red-200">{error}</p>}
        {notice && <p className="rounded-lg bg-emerald-50 px-3 py-2 text-sm text-emerald-800 ring-1 ring-emerald-200">{notice}</p>}

        {/* Kurumsal Kimlik */}
        <section className="card space-y-3.5 p-4">
          <div className="flex items-center justify-between gap-2">
            <h3 className="card-title">Kurumsal kimlik ve kalıp</h3>
            {!canEditDesign && <span className="badge bg-mist text-lead">Yalnız yönetici</span>}
          </div>

          {/* Logo */}
          <div>
            <span className="label text-xs">Birim logosu</span>
            <div className="flex items-center gap-3">
              {design.logoKey ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={`/api/org/term-reports/logo/${design.logoKey}`} alt="Birim logosu" className="h-12 w-12 rounded border border-rule bg-white object-contain p-1" />
              ) : (
                <div className="flex h-12 w-12 items-center justify-center rounded border border-dashed border-rule text-[10px] text-lead">Logo yok</div>
              )}
              {canEditDesign && (
                <div className="flex flex-wrap gap-2">
                  <label className={`btn-secondary cursor-pointer text-xs ${logoBusy ? "opacity-50" : ""}`}>
                    {logoBusy ? "Yükleniyor…" : design.logoKey ? "Değiştir" : "Logo yükle"}
                    <input
                      type="file"
                      accept="image/png,image/jpeg,image/webp"
                      className="sr-only"
                      disabled={logoBusy}
                      onChange={(e) => {
                        void handleLogoUpload(e.target.files?.[0] ?? null);
                        e.target.value = "";
                      }}
                    />
                  </label>
                  {design.logoKey && (
                    <button type="button" className="btn-danger text-xs" disabled={logoBusy} onClick={() => void handleLogoRemove()}>
                      Kaldır
                    </button>
                  )}
                </div>
              )}
            </div>
            <p className="mt-1 text-[11px] text-lead">PNG, JPG veya WEBP · en fazla 2 MB.</p>
          </div>

          {/* Kalıp */}
          <div>
            <span className="label text-xs">Kalıp</span>
            <div className="grid gap-1.5">
              {REPORT_THEMES.map((t) => {
                const meta = REPORT_THEME_META[t];
                const active = design.theme === t;
                return (
                  <button
                    key={t}
                    type="button"
                    disabled={!canEditDesign}
                    onClick={() => setDesign((d) => ({ ...d, theme: t }))}
                    className={`rounded-md border px-3 py-2 text-left text-xs transition ${
                      active ? "border-graphite bg-paper font-semibold text-graphite" : "border-rule text-lead hover:text-graphite"
                    }`}
                  >
                    <div>{meta.label}</div>
                    <div className="font-normal text-lead">{meta.description}</div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Renk */}
          <div>
            <span className="label text-xs">Ana renk</span>
            <div className="flex flex-wrap gap-2">
              {REPORT_ACCENT_KEYS.map((k) => {
                const a = REPORT_ACCENTS[k];
                const active = design.accent === k;
                return (
                  <button
                    key={k}
                    type="button"
                    disabled={!canEditDesign}
                    onClick={() => setDesign((d) => ({ ...d, accent: k }))}
                    title={a.label}
                    aria-label={a.label}
                    className={`flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs ${
                      active ? "border-graphite bg-paper font-semibold text-graphite" : "border-rule text-lead"
                    }`}
                  >
                    <span className="size-3 rounded-full" style={{ backgroundColor: a.main }} />
                    {a.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Başlıklar */}
          <div className="grid gap-2 sm:grid-cols-2">
            <div>
              <label className="label text-xs">Karne başlığı</label>
              <input
                className="input py-1.5 text-xs"
                maxLength={100}
                disabled={!canEditDesign}
                placeholder={defaultTitle}
                value={design.title}
                onChange={(e) => setDesign((d) => ({ ...d, title: e.target.value }))}
              />
            </div>
            <div>
              <label className="label text-xs">Alt başlık</label>
              <input
                className="input py-1.5 text-xs"
                maxLength={120}
                disabled={!canEditDesign}
                placeholder="ör. 2024–2025 Eğitim Yılı"
                value={design.subtitle}
                onChange={(e) => setDesign((d) => ({ ...d, subtitle: e.target.value }))}
              />
            </div>
          </div>

          <div>
            <label className="label text-xs">Kısa açılış / veli notu (isteğe bağlı)</label>
            <textarea
              className="input py-1.5 text-xs"
              rows={2}
              maxLength={300}
              disabled={!canEditDesign}
              placeholder="ör. Kıymetli velimiz, öğrencimizin dönem içi gayret ve gelişim özetidir."
              value={design.intro}
              onChange={(e) => setDesign((d) => ({ ...d, intro: e.target.value }))}
            />
          </div>

          {/* İmza satırları */}
          <div>
            <div className="mb-1 flex items-center justify-between">
              <span className="label mb-0 text-xs">İmza satırları (1–4)</span>
              {canEditDesign && design.signatures.length < 4 && (
                <button
                  type="button"
                  className="text-xs font-semibold text-brand-600 hover:underline"
                  onClick={() => setDesign((d) => ({ ...d, signatures: [...d.signatures, "İmza"] }))}
                >
                  + Ekle
                </button>
              )}
            </div>
            <div className="space-y-1.5">
              {design.signatures.map((sig, idx) => (
                <div key={idx} className="flex gap-1.5">
                  <input
                    className="input flex-1 py-1 text-xs"
                    maxLength={40}
                    disabled={!canEditDesign}
                    value={sig}
                    onChange={(e) => {
                      const v = e.target.value;
                      setDesign((d) => ({ ...d, signatures: d.signatures.map((x, i) => (i === idx ? v : x)) }));
                    }}
                  />
                  {canEditDesign && design.signatures.length > 1 && (
                    <button
                      type="button"
                      className="btn-secondary px-2 py-1 text-xs"
                      onClick={() => setDesign((d) => ({ ...d, signatures: d.signatures.filter((_, i) => i !== idx) }))}
                    >
                      Sil
                    </button>
                  )}
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* Bölüm (Blok) Seçici */}
        <section className="card space-y-3 p-4">
          <h3 className="card-title">Karnede neler gözüksün?</h3>
          <div className="space-y-1">
            {orderedBlocks.map((b, idx) => {
              const checked = design.blocks.includes(b);
              return (
                <div key={b} className="flex items-center justify-between gap-2 rounded px-2 py-1 hover:bg-paper">
                  <label className="flex flex-1 cursor-pointer items-center gap-2 text-xs">
                    <input
                      type="checkbox"
                      className="accent-graphite"
                      disabled={!canEditDesign}
                      checked={checked}
                      onChange={() => toggleBlock(b)}
                    />
                    <span className={checked ? "font-medium text-graphite" : "text-lead"}>{REPORT_BLOCK_LABELS[b]}</span>
                  </label>
                  {canEditDesign && (
                    <div className="flex gap-1">
                      <button type="button" aria-label="Yukarı" className="rounded px-1.5 py-0.5 text-xs text-lead hover:bg-mist disabled:opacity-30" disabled={idx === 0} onClick={() => moveBlock(b, -1)}>↑</button>
                      <button type="button" aria-label="Aşağı" className="rounded px-1.5 py-0.5 text-xs text-lead hover:bg-mist disabled:opacity-30" disabled={idx === orderedBlocks.length - 1} onClick={() => moveBlock(b, 1)}>↓</button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          {/* Yazılı gösterim biçimi */}
          {report.capabilities.assessments && design.blocks.includes("written") && (
            <div className="space-y-2 border-t border-rule pt-3 text-xs">
              <div className="font-semibold text-graphite">Yazılı / temrin görünümü</div>
              <div className="flex flex-wrap gap-3">
                <label className="flex items-center gap-1.5">
                  <input type="radio" disabled={!canEditDesign} checked={design.writtenMode === "individual"} onChange={() => setDesign((d) => ({ ...d, writtenMode: "individual" }))} />
                  Sınav sınav
                </label>
                <label className="flex items-center gap-1.5">
                  <input type="radio" disabled={!canEditDesign} checked={design.writtenMode === "course"} onChange={() => setDesign((d) => ({ ...d, writtenMode: "course" }))} />
                  Ders ortalaması
                </label>
              </div>
              {design.writtenMode === "individual" && (
                <label className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    disabled={!canEditDesign}
                    checked={design.showInstitutionAvg}
                    onChange={(e) => setDesign((d) => ({ ...d, showInstitutionAvg: e.target.checked }))}
                  />
                  Birim (kurum) ortalamasını göster
                </label>
              )}
              {allTitleNames.length > 0 && design.writtenMode === "individual" && (
                <div className="space-y-1 pt-1">
                  <div className="text-[11px] text-lead">Bu dönemde gösterilecek sınavlar:</div>
                  {report.available.assessmentTitles.map((t) => {
                    const active = selection.assessmentTitles === null || selection.assessmentTitles.includes(t.title);
                    return (
                      <label key={t.title} className="flex items-center gap-2">
                        <input
                          type="checkbox"
                          checked={active}
                          onChange={() => setSelection((s) => ({ ...s, assessmentTitles: toggleListFilter(s.assessmentTitles, allTitleNames, t.title) }))}
                        />
                        <span>{t.title} <span className="text-lead">({t.courseName})</span></span>
                      </label>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* Deneme seçimi */}
          {report.capabilities.commonExams && allExamIds.length > 0 && design.blocks.includes("exams") && (
            <div className="space-y-1 border-t border-rule pt-3 text-xs">
              <div className="font-semibold text-graphite">Bu dönemde gösterilecek denemeler</div>
              {report.available.exams.map((ex) => {
                const active = selection.examIds === null || selection.examIds.includes(ex.id);
                return (
                  <label key={ex.id} className="flex items-center gap-2">
                    <input
                      type="checkbox"
                      checked={active}
                      onChange={() => setSelection((s) => ({ ...s, examIds: toggleListFilter(s.examIds, allExamIds, ex.id) }))}
                    />
                    <span>{ex.name}</span>
                  </label>
                );
              })}
            </div>
          )}

          {/* Görüş kaynakları */}
          {allCommentKeys.length > 0 && design.blocks.includes("comments") && (
            <div className="space-y-1 border-t border-rule pt-3 text-xs">
              <div className="font-semibold text-graphite">Karnede basılacak görüşler</div>
              {report.available.commentSources.map((src) => {
                const active = selection.commentKeys === null || selection.commentKeys.includes(src.key);
                return (
                  <label key={src.key} className="flex items-center gap-2">
                    <input
                      type="checkbox"
                      checked={active}
                      onChange={() => setSelection((s) => ({ ...s, commentKeys: toggleListFilter(s.commentKeys, allCommentKeys, src.key) }))}
                    />
                    <span>{src.label}</span>
                  </label>
                );
              })}
            </div>
          )}
        </section>

        <button type="button" className="btn-primary w-full justify-center py-2.5" disabled={saving} onClick={() => void saveAll()}>
          {saving ? "Kaydediliyor…" : "Ayarları kaydet"}
        </button>
      </div>

      {/* Sağ: Canlı Önizleme */}
      <div className="space-y-3">
        <div className="card flex flex-wrap items-center justify-between gap-2 px-3.5 py-2.5">
          <span className="text-xs font-semibold text-graphite">Canlı A4 önizleme</span>
          {report.students.length > 0 && (
            <select
              aria-label="Önizleme öğrencisi"
              className="input w-auto py-1 text-xs"
              value={previewStudent?.id ?? ""}
              onChange={(e) => setStudentId(e.target.value)}
            >
              {report.students.map((s) => <option key={s.id} value={s.id}>{s.name} ({s.studentNo})</option>)}
            </select>
          )}
        </div>
        {previewStudent ? (
          <TermReportCard
            report={{ ...report, design, selection }}
            student={previewStudent}
            defaultTitle={defaultTitle}
            preview
          />
        ) : (
          <div className="card p-6 text-center text-sm text-lead">Önizleme için bu sınıfta en az bir öğrenci olmalı.</div>
        )}
      </div>
    </div>
  );
}
