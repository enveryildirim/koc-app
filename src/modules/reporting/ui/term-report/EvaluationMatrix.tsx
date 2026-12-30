"use client";
import { useState } from "react";
import Link from "next/link";
import { send } from "@/shared/ui/request";
import {
  CONDUCT_KEYS,
  DEFAULT_RATING_SCALE,
  EVALUATION_LIMITS,
  EVALUATION_PRESETS,
  RATING_TONES,
  slugKey,
  type Conduct,
  type EvaluationFormConfig,
  type ExtraField,
} from "../../term-report";

type StudentRow = {
  id: string;
  name: string;
  studentNo: string;
  conduct: string;
  ratings: Record<string, Conduct>;
  studentExtras: Record<string, string>;
};

type SaveState = "saving" | "saved" | "error";

export default function EvaluationMatrix({
  termId,
  classroomId,
  classroomName,
  form: initialForm,
  classExtras: initialClassExtras,
  students: initialStudents,
  previewBase,
  canConfigure,
}: {
  termId: string;
  classroomId: string;
  classroomName: string;
  form: EvaluationFormConfig;
  classExtras: Record<string, string>;
  students: StudentRow[];
  previewBase: string;
  canConfigure: boolean;
}) {
  const [form, setForm] = useState<EvaluationFormConfig>(initialForm);
  const [draft, setDraft] = useState<EvaluationFormConfig>(initialForm);
  const [editingForm, setEditingForm] = useState(false);
  const [classExtras, setClassExtras] = useState<Record<string, string>>(initialClassExtras);
  const [students, setStudents] = useState<StudentRow[]>(initialStudents);
  const [state, setState] = useState<Record<string, SaveState>>({});
  const [classState, setClassState] = useState<SaveState | null>(null);
  const [formBusy, setFormBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const flash = (msg: string) => {
    setNotice(msg);
    setTimeout(() => setNotice(""), 2500);
  };

  async function saveFormConfig(next: EvaluationFormConfig) {
    setFormBusy(true);
    setError("");
    const r = await send("/api/org/term-reports/form", "PUT", next);
    setFormBusy(false);
    if (!r.ok) {
      setError(r.error);
      return;
    }
    const saved = r.data as EvaluationFormConfig;
    setForm(saved);
    setDraft(saved);
    setEditingForm(false);
    flash("Değerlendirme formu kaydedildi.");
  }

  async function saveRating(studentId: string, criterionId: string, value: Conduct | "") {
    setStudents((list) =>
      list.map((s) => {
        if (s.id !== studentId) return s;
        const next = { ...s.ratings };
        if (value) next[criterionId] = value;
        else delete next[criterionId];
        return { ...s, ratings: next };
      }),
    );
    setState((st) => ({ ...st, [studentId]: "saving" }));
    const r = await send("/api/org/term-reports", "PUT", { termId, studentId, ratings: { [criterionId]: value } });
    setState((st) => ({ ...st, [studentId]: r.ok ? "saved" : "error" }));
    if (!r.ok) setError(r.error);
  }

  async function saveLegacyConduct(studentId: string, conduct: string) {
    setStudents((list) => list.map((s) => (s.id === studentId ? { ...s, conduct } : s)));
    setState((st) => ({ ...st, [studentId]: "saving" }));
    const r = await send("/api/org/term-reports", "PUT", { termId, studentId, conduct });
    setState((st) => ({ ...st, [studentId]: r.ok ? "saved" : "error" }));
    if (!r.ok) setError(r.error);
  }

  async function saveStudentExtra(studentId: string, fieldId: string, value: string) {
    setStudents((list) =>
      list.map((s) => {
        if (s.id !== studentId) return s;
        const next = { ...s.studentExtras };
        const t = value.trim();
        if (t) next[fieldId] = t;
        else delete next[fieldId];
        return { ...s, studentExtras: next };
      }),
    );
    setState((st) => ({ ...st, [studentId]: "saving" }));
    const r = await send("/api/org/term-reports", "PUT", { termId, studentId, extras: { [fieldId]: value.trim() } });
    setState((st) => ({ ...st, [studentId]: r.ok ? "saved" : "error" }));
    if (!r.ok) setError(r.error);
  }

  async function saveClassExtra(fieldId: string, value: string) {
    const trimmed = value.trim();
    setClassExtras((prev) => ({ ...prev, [fieldId]: trimmed }));
    setClassState("saving");
    const r = await send("/api/org/term-reports/selection", "PUT", {
      termId,
      classExtrasPatch: { classroomId, values: { [fieldId]: trimmed } },
    });
    setClassState(r.ok ? "saved" : "error");
    if (!r.ok) setError(r.error);
  }

  async function bulkFillColumn(criterionId: string, value: Conduct) {
    if (!students.length) return;
    setError("");
    const updates = students.map((s) => ({ studentId: s.id, ratings: { [criterionId]: value } }));
    const r = await send("/api/org/term-reports/ratings", "PUT", { termId, classroomId, updates });
    if (!r.ok) {
      setError(r.error);
      return;
    }
    setStudents((list) => list.map((s) => ({ ...s, ratings: { ...s.ratings, [criterionId]: value } })));
    flash(`Tüm öğrenciler “${form.scale[value]}” olarak dolduruldu.`);
  }

  function cycleRating(studentId: string, criterionId: string, current?: Conduct) {
    const idx = current ? CONDUCT_KEYS.indexOf(current) : -1;
    const next: Conduct | "" = idx === -1 ? "VERY_GOOD" : idx < CONDUCT_KEYS.length - 1 ? CONDUCT_KEYS[idx + 1] : "";
    void saveRating(studentId, criterionId, next);
  }

  const uniqueId = (base: string, existing: string[]) => {
    const slug = slugKey(base);
    if (!existing.includes(slug)) return slug;
    let i = 2;
    while (existing.includes(`${slug}_${i}`)) i++;
    return `${slug}_${i}`;
  };

  const addDraftCriterion = () => {
    if (draft.criteria.length >= EVALUATION_LIMITS.maxCriteria) return;
    const id = uniqueId(`kriter_${draft.criteria.length + 1}`, draft.criteria.map((c) => c.id));
    setDraft((d) => ({ ...d, criteria: [...d.criteria, { id, label: "Yeni kriter" }] }));
  };

  const moveDraftCriterion = (idx: number, dir: -1 | 1) => {
    const target = idx + dir;
    if (target < 0 || target >= draft.criteria.length) return;
    setDraft((d) => {
      const next = [...d.criteria];
      [next[idx], next[target]] = [next[target], next[idx]];
      return { ...d, criteria: next };
    });
  };

  const addDraftExtra = (label: string, scope: ExtraField["scope"]) => {
    if (draft.extraFields.length >= EVALUATION_LIMITS.maxExtraFields) return;
    const id = uniqueId(label, draft.extraFields.map((e) => e.id));
    setDraft((d) => ({ ...d, extraFields: [...d.extraFields, { id, label, scope }] }));
  };

  const ratedCount = form.criteria.length
    ? students.filter((s) => form.criteria.some((c) => c.id in s.ratings)).length
    : students.filter((s) => !!s.conduct).length;

  const classFields = form.extraFields.filter((f) => f.scope === "class");
  const studentFields = form.extraFields.filter((f) => f.scope === "student");

  return (
    <div className="space-y-4">
      {error && <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700 ring-1 ring-red-200">{error}</p>}
      {notice && <p className="rounded-lg bg-emerald-50 px-3 py-2 text-sm text-emerald-800 ring-1 ring-emerald-200">{notice}</p>}

      {/* Üst durum ve form yönetimi */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="text-sm text-lead">
          <b className="text-graphite">{ratedCount} / {students.length}</b> öğrenci değerlendirildi
          {form.criteria.length > 0 && <span className="ml-2">· {form.criteria.length} kriter</span>}
        </div>
        {canConfigure && (
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              className="btn-secondary text-xs"
              onClick={() => {
                setDraft(form);
                setEditingForm((v) => !v);
              }}
            >
              {editingForm ? "Form ayarlarını kapat" : form.criteria.length ? "Form kriterlerini düzenle" : "Özel form kur"}
            </button>
          </div>
        )}
      </div>

      {/* Form henüz kurulmamışsa hazır şablon önerileri */}
      {form.criteria.length === 0 && !editingForm && canConfigure && (
        <div className="card p-4">
          <h3 className="card-title">Hızlı başlangıç: değerlendirme şablonu seçin</h3>
          <p className="mt-0.5 text-xs text-lead">Bir şablonla başlayıp maddeleri istediğiniz zaman düzenleyebilirsiniz. Aşağıda basit adab notunu kullanmaya da devam edebilirsiniz.</p>
          <div className="mt-3 grid gap-2 sm:grid-cols-3">
            {(Object.keys(EVALUATION_PRESETS) as (keyof typeof EVALUATION_PRESETS)[]).map((k) => {
              const p = EVALUATION_PRESETS[k];
              return (
                <button
                  key={k}
                  type="button"
                  disabled={formBusy}
                  onClick={() => void saveFormConfig(p.config)}
                  className="rounded-lg border border-rule bg-paper p-3 text-left transition hover:border-graphite"
                >
                  <div className="font-semibold text-graphite">{p.label}</div>
                  <div className="mt-0.5 text-xs text-lead">{p.description}</div>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Kriter ve ek alan düzenleyici (yalnız yönetici) */}
      {editingForm && canConfigure && (
        <div className="card space-y-4 p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="card-title">Değerlendirme formu ayarları</h3>
            <div className="flex flex-wrap gap-1.5">
              {(Object.keys(EVALUATION_PRESETS) as (keyof typeof EVALUATION_PRESETS)[]).map((k) => (
                <button key={k} type="button" className="rounded border border-rule px-2 py-1 text-xs hover:bg-paper" onClick={() => setDraft(EVALUATION_PRESETS[k].config)}>
                  {EVALUATION_PRESETS[k].label}
                </button>
              ))}
            </div>
          </div>

          <div>
            <div className="mb-1.5 flex items-center justify-between">
              <span className="label mb-0">Derecelendirme kriterleri ({draft.criteria.length}/{EVALUATION_LIMITS.maxCriteria})</span>
              <button type="button" className="text-xs font-semibold text-brand-600 hover:underline" onClick={addDraftCriterion}>+ Kriter ekle</button>
            </div>
            <div className="space-y-1.5">
              {draft.criteria.map((c, idx) => (
                <div key={c.id} className="flex items-center gap-1.5">
                  <input
                    className="input flex-1 py-1 text-sm"
                    value={c.label}
                    maxLength={EVALUATION_LIMITS.maxLabel}
                    onChange={(e) => {
                      const val = e.target.value;
                      setDraft((d) => ({ ...d, criteria: d.criteria.map((x, i) => (i === idx ? { ...x, label: val } : x)) }));
                    }}
                  />
                  <button type="button" aria-label="Yukarı taşı" className="btn-secondary px-2 py-1 text-xs" disabled={idx === 0} onClick={() => moveDraftCriterion(idx, -1)}>↑</button>
                  <button type="button" aria-label="Aşağı taşı" className="btn-secondary px-2 py-1 text-xs" disabled={idx === draft.criteria.length - 1} onClick={() => moveDraftCriterion(idx, 1)}>↓</button>
                  <button type="button" aria-label="Kaldır" className="btn-danger px-2 py-1 text-xs" onClick={() => setDraft((d) => ({ ...d, criteria: d.criteria.filter((_, i) => i !== idx) }))}>Sil</button>
                </div>
              ))}
              {draft.criteria.length === 0 && <p className="text-xs text-lead">Henüz kriter eklenmedi.</p>}
            </div>
          </div>

          <div>
            <span className="label">4 basamaklı derece adları</span>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              {CONDUCT_KEYS.map((k) => (
                <div key={k}>
                  <input
                    className="input py-1 text-xs"
                    aria-label={`${DEFAULT_RATING_SCALE[k]} etiketi`}
                    maxLength={EVALUATION_LIMITS.maxScaleLabel}
                    value={draft.scale[k]}
                    onChange={(e) => setDraft((d) => ({ ...d, scale: { ...d.scale, [k]: e.target.value } }))}
                  />
                </div>
              ))}
            </div>
          </div>

          <div>
            <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2">
              <span className="label mb-0">Ek karne alanları ({draft.extraFields.length}/{EVALUATION_LIMITS.maxExtraFields})</span>
              <div className="flex flex-wrap gap-1.5">
                <button type="button" className="text-xs text-brand-600 hover:underline" onClick={() => addDraftExtra("Kulübü", "student")}>+ Kulübü (öğrenci)</button>
                <button type="button" className="text-xs text-brand-600 hover:underline" onClick={() => addDraftExtra("Okuduğum Kitap", "class")}>+ Okuduğum Kitap (grup)</button>
                <button type="button" className="text-xs font-semibold text-brand-600 hover:underline" onClick={() => addDraftExtra("Yeni alan", "student")}>+ Alan ekle</button>
              </div>
            </div>
            <div className="space-y-1.5">
              {draft.extraFields.map((f, idx) => (
                <div key={f.id} className="flex flex-wrap items-center gap-1.5">
                  <input
                    className="input min-w-40 flex-1 py-1 text-sm"
                    value={f.label}
                    maxLength={EVALUATION_LIMITS.maxLabel}
                    onChange={(e) => {
                      const val = e.target.value;
                      setDraft((d) => ({ ...d, extraFields: d.extraFields.map((x, i) => (i === idx ? { ...x, label: val } : x)) }));
                    }}
                  />
                  <select
                    className="input w-40 py-1 text-xs"
                    value={f.scope}
                    onChange={(e) => {
                      const scope = e.target.value === "class" ? "class" : "student";
                      setDraft((d) => ({ ...d, extraFields: d.extraFields.map((x, i) => (i === idx ? { ...x, scope } : x)) }));
                    }}
                  >
                    <option value="student">Öğrenci bazlı</option>
                    <option value="class">Grup bazlı (ortak)</option>
                  </select>
                  <button type="button" className="btn-danger px-2 py-1 text-xs" onClick={() => setDraft((d) => ({ ...d, extraFields: d.extraFields.filter((_, i) => i !== idx) }))}>Sil</button>
                </div>
              ))}
            </div>
          </div>

          <div className="flex items-center justify-end gap-2 border-t border-rule pt-3">
            <button type="button" className="btn-secondary" onClick={() => setEditingForm(false)}>Vazgeç</button>
            <button type="button" className="btn-primary" disabled={formBusy} onClick={() => void saveFormConfig(draft)}>
              {formBusy ? "Kaydediliyor…" : "Formu kaydet"}
            </button>
          </div>
        </div>
      )}

      {/* Grup bazlı ek alanlar (ör. Okuduğum Kitap) */}
      {classFields.length > 0 && (
        <div className="card space-y-2 p-3.5">
          <div className="flex items-center justify-between text-xs text-lead">
            <span><b className="text-graphite">{classroomName}</b> için ortak ek bilgiler</span>
            <span>{classState === "saving" ? "kaydediliyor…" : classState === "saved" ? "kaydedildi ✓" : classState === "error" ? "kaydedilemedi" : ""}</span>
          </div>
          <div className="grid gap-2 sm:grid-cols-2">
            {classFields.map((f) => (
              <div key={f.id}>
                <label className="label text-xs">{f.label}</label>
                <input
                  className="input py-1.5 text-sm"
                  maxLength={500}
                  defaultValue={classExtras[f.id] ?? ""}
                  placeholder={`${classroomName} için ortak metin`}
                  onBlur={(e) => {
                    if (e.target.value.trim() !== (classExtras[f.id] ?? "")) void saveClassExtra(f.id, e.target.value);
                  }}
                />
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Değerlendirme matrisi */}
      <div className="card overflow-x-auto">
        {form.criteria.length > 0 && (
          <div className="border-b border-rule/70 bg-paper px-3 py-2 text-xs text-lead">
            İpucu: hücreye tıklayınca derece değişir (<b className="text-graphite">{form.scale.VERY_GOOD} → {form.scale.GOOD} → {form.scale.FAIR} → {form.scale.POOR}</b>). Sütun başlığındaki düğmelerle tüm sınıfı tek tıkla doldurabilirsiniz.
          </div>
        )}
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-rule text-left text-xs text-lead">
              <th className="pin sticky left-0 z-10 bg-paper px-3 py-2 font-medium">Öğrenci</th>
              {form.criteria.length > 0 ? (
                form.criteria.map((c) => (
                  <th key={c.id} className="min-w-28 px-2 py-2 text-center align-bottom font-medium">
                    <div className="leading-tight text-graphite">{c.label}</div>
                    <div className="mt-1 flex justify-center gap-1">
                      <button
                        type="button"
                        className="rounded bg-emerald-50 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-800 hover:bg-emerald-100"
                        onClick={() => void bulkFillColumn(c.id, "VERY_GOOD")}
                        title={`Tüm öğrencilere “${form.scale.VERY_GOOD}” ver`}
                      >
                        Tümü {form.scale.VERY_GOOD}
                      </button>
                      <button
                        type="button"
                        className="rounded bg-sky-50 px-1.5 py-0.5 text-[10px] font-semibold text-sky-800 hover:bg-sky-100"
                        onClick={() => void bulkFillColumn(c.id, "GOOD")}
                        title={`Tüm öğrencilere “${form.scale.GOOD}” ver`}
                      >
                        {form.scale.GOOD}
                      </button>
                    </div>
                  </th>
                ))
              ) : (
                <th className="px-3 py-2 font-medium">Adab</th>
              )}
              {studentFields.map((f) => (
                <th key={f.id} className="min-w-36 px-2 py-2 font-medium">{f.label}</th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-rule/70">
            {students.map((s) => (
              <tr key={s.id} className="align-middle">
                <td className="pin sticky left-0 z-10 bg-surface px-3 py-2">
                  <Link href={`${previewBase}${s.id}`} className="font-medium hover:text-brand-600">{s.name}</Link>
                  <span className="block text-xs text-lead">
                    {s.studentNo}
                    {state[s.id] === "saving" && " · kaydediliyor…"}
                    {state[s.id] === "saved" && " · ✓"}
                    {state[s.id] === "error" && <span className="text-red-700"> · hata</span>}
                  </span>
                </td>
                {form.criteria.length > 0 ? (
                  form.criteria.map((c) => {
                    const val = s.ratings[c.id];
                    const tone = val ? RATING_TONES[val] : null;
                    return (
                      <td key={c.id} className="px-1.5 py-1.5 text-center">
                        <button
                          type="button"
                          onClick={() => cycleRating(s.id, c.id, val)}
                          aria-label={`${s.name} — ${c.label}: ${val ? form.scale[val] : "boş"}`}
                          className={`min-w-20 rounded px-2 py-1 text-xs font-semibold ring-1 transition ${
                            tone ? tone.cls : "bg-surface text-lead ring-rule hover:ring-graphite/40"
                          }`}
                        >
                          {val ? form.scale[val] : "—"}
                        </button>
                      </td>
                    );
                  })
                ) : (
                  <td className="px-3 py-2">
                    <select
                      aria-label={`${s.name} adab notu`}
                      className="input w-40 py-1 text-sm"
                      value={s.conduct}
                      onChange={(e) => void saveLegacyConduct(s.id, e.target.value)}
                    >
                      <option value="">—</option>
                      {CONDUCT_KEYS.map((k) => <option key={k} value={k}>{form.scale[k]}</option>)}
                    </select>
                  </td>
                )}
                {studentFields.map((f) => (
                  <td key={f.id} className="px-2 py-1.5">
                    <input
                      aria-label={`${s.name} — ${f.label}`}
                      className="input py-1 text-xs"
                      maxLength={500}
                      defaultValue={s.studentExtras[f.id] ?? ""}
                      onBlur={(e) => {
                        if (e.target.value.trim() !== (s.studentExtras[f.id] ?? "")) void saveStudentExtra(s.id, f.id, e.target.value);
                      }}
                    />
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
