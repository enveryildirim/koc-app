"use client";
import { useMemo, useState } from "react";
import Link from "next/link";
import { QUESTION_TYPES, type QuestionType } from "@/modules/question-bank";
import QuestionView from "@/modules/question-bank/ui/QuestionView";
import { PRACTICE_MATCH_KINDS, type PracticeMatchKind } from "../practice";
import type { PracticeSuggestions } from "../internal/for-practice";
import PracticeBundleDrawer, { type PracticeQuestionInfo } from "./PracticeBundleDrawer";

/** Sorunun kendisi neden yeniden kullanılamıyor */
const BLOCKED = { missing: "Soru havuzdan silinmiş", archived: "Soru arşivde, yeniden kullanılamaz", pending: "Soru onay bekliyor, yeniden kullanılamaz" } as const;

const MATCH_BADGE: Record<PracticeMatchKind, string> = {
  sibling: "bg-sky-100 text-sky-900",
  same: "bg-amber-100 text-amber-900",
  outcome: "bg-emerald-50 text-emerald-800",
  topic: "bg-mist text-graphite",
};

const INITIAL_CANDIDATES = 4;
const IMG = (id: string) => `/api/org/question-bank/questions/${id}/image`;

/**
 * Yanlış yapılan sorular konu bazlı kartlarda gruplanır. Öğretmen aynı soruları ve / ya da havuzdaki benzer,
 * aynı kazanım veya aynı konu sorularını işaretleyip çalışma kağıdı, deneme ya da ikisini birden oluşturur.
 * Öğrenciye kendiliğinden bir şey gitmez.
 */
export default function PracticePicker({ data, baseName }: { data: PracticeSuggestions; baseName: string }) {
  const [sel, setSel] = useState<string[]>([]);
  const [expanded, setExpanded] = useState<Record<string, boolean>>({});
  const [bundleOpen, setBundleOpen] = useState(false);

  const toggle = (id: string) => setSel((l) => (l.includes(id) ? l.filter((x) => x !== id) : [...l, id]));
  const toggleExpand = (key: string) => setExpanded((m) => ({ ...m, [key]: !m[key] }));

  const groups = data.groups;
  const groupsWithCandidates = groups.filter((g) => g.candidates.length > 0);
  const groupsWithout = groups.length - groupsWithCandidates.length;
  const reusable = useMemo(() => data.items.filter((i) => !i.blocked).map((i) => i.id), [data.items]);
  const reusableSet = useMemo(() => new Set(reusable), [reusable]);

  const infoById = useMemo(() => {
    const map = new Map<string, PracticeQuestionInfo>();
    for (const it of data.items) {
      map.set(it.id, {
        label: `${it.section} ${it.no}`,
        subject: it.subject || it.section,
        type: it.type,
        answer: it.answer,
        optionCount: it.optionCount,
      });
    }
    for (const g of data.groups) {
      for (const c of g.candidates) {
        if (!map.has(c.id)) {
          map.set(c.id, {
            label: c.topic ? `${c.subject} · ${c.topic}` : c.subject,
            subject: c.subject,
            type: c.type,
            answer: c.answer,
            optionCount: c.optionCount,
          });
        }
      }
    }
    return map;
  }, [data.items, data.groups]);

  const selectedSet = useMemo(() => new Set(sel), [sel]);
  const selectedWrongs = useMemo(() => sel.filter((id) => reusableSet.has(id)), [sel, reusableSet]);
  const selectedCandidates = useMemo(() => sel.filter((id) => !reusableSet.has(id)), [sel, reusableSet]);

  // Yanlış yapılan soruların kendileri; işaretli havuz önerileri korunur
  const allSame = () => setSel((l) => [...new Set([...l, ...reusable])]);

  // Her konudan yanlış sayısı kadar taze öneri (gruplar arası çakışmasız; işaretli yanlış sorular korunur)
  const pickFreshByGroup = () => {
    const picked = new Set<string>();
    for (const g of groups) {
      let need = g.wrongs.length;
      for (const c of g.candidates) {
        if (need <= 0) break;
        if (picked.has(c.id) || reusableSet.has(c.id)) continue;
        picked.add(c.id);
        need--;
      }
    }
    setSel((l) => [...new Set([...l.filter((id) => reusableSet.has(id)), ...picked])]);
  };

  // Tek bir konunun önerilerinden yanlış sayısı kadar seç (henüz seçilmemiş olanlara öncelik verir)
  const pickForGroup = (groupKey: string) => {
    const g = groups.find((x) => x.key === groupKey);
    if (!g) return;
    const need = Math.min(g.wrongs.length, g.candidates.length);
    const chosenHere: string[] = [];
    for (const c of g.candidates) {
      if (chosenHere.length >= need) break;
      if (!selectedSet.has(c.id)) chosenHere.push(c.id);
    }
    for (const c of g.candidates) {
      if (chosenHere.length >= need) break;
      if (!chosenHere.includes(c.id)) chosenHere.push(c.id);
    }
    setSel((l) => [...new Set([...l, ...chosenHere])]);
  };

  const buildHref = (purpose: "worksheet" | "exam") => {
    const suffix = purpose === "worksheet" ? "çalışma kağıdı" : "tekrar denemesi";
    const name = `${baseName} · ${suffix}`.slice(0, 120);
    return `/kurum/denemeler/havuzdan?${new URLSearchParams({
      select: sel.join(","),
      purpose,
      group: "subject",
      name,
      ...(data.exam.courseId ? { course: data.exam.courseId } : {}),
    })}`;
  };

  return (
    <div>
      <div className="mb-3 flex flex-wrap items-center gap-3 text-sm">
        <span>
          <b className="num">{data.items.length}</b> yanlış / boş soru · <b className="num">{groups.length}</b> konu
          {groupsWithout > 0 && <span className="text-lead"> · {groupsWithout} konunun havuzda önerisi yok</span>}
        </span>
        {reusable.length > 0 && (
          <button type="button" className="text-[13px] text-lead hover:text-graphite" onClick={allSame}>
            Yanlışların hepsini işaretle
          </button>
        )}
        {groupsWithCandidates.length > 0 && (
          <button type="button" className="text-[13px] text-lead hover:text-graphite" onClick={pickFreshByGroup}>
            Her konudan yanlış sayısı kadar taze soru seç
          </button>
        )}
        {sel.length > 0 && (
          <button type="button" className="text-[13px] text-lead hover:text-graphite" onClick={() => setSel([])}>
            Seçimi temizle
          </button>
        )}
      </div>

      <ol className="space-y-3">
        {groups.map((g) => {
          const isOpen = !!expanded[g.key];
          const shown = isOpen ? g.candidates : g.candidates.slice(0, INITIAL_CANDIDATES);
          const hidden = g.candidates.length - shown.length;
          const unseenCount = g.candidates.filter((c) => !c.seen).length;
          const quickCount = Math.min(g.wrongs.length, g.candidates.length);
          const noList = g.wrongs.map((w) => `#${w.no}`).join(", ");
          return (
            <li key={g.key} className="card overflow-hidden">
              <div className="flex flex-wrap items-center gap-x-2 gap-y-1 border-b border-rule px-3 py-1.5 text-[13px]">
                <b className="font-semibold">{g.section}</b>
                {g.topic && <span className="min-w-0 truncate text-lead">· {g.topic}</span>}
                <span className="text-xs text-lead">
                  {g.wrongs.length > 1 ? `(${g.wrongs.length} yanlış: ${noList})` : noList}
                </span>
                {data.students > 1 && (
                  <span className="ml-auto shrink-0 text-lead">
                    {g.wrongs.length > 1 ? "en çok " : ""}<b className="num text-graphite">{g.maxWrong}</b> öğrenci yanlış / boş
                  </span>
                )}
              </div>
              <div className="grid gap-0 md:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
                {/* Sol: yanlış yapılan sorular */}
                <div className="divide-y divide-rule/60 border-b border-rule/60 md:border-r md:border-b-0">
                  {g.wrongs.map((it) => {
                    const on = selectedSet.has(it.id);
                    return (
                      <div key={it.id} className={`p-3 ${on ? "bg-mist ring-2 ring-ink ring-inset" : "bg-mist/30"}`}>
                        <div className="mb-1 flex flex-wrap items-center justify-between gap-x-3 gap-y-1 text-xs text-lead">
                          <span>
                            {g.wrongs.length > 1 ? (
                              <>
                                <b className="text-graphite">#{it.no}</b>
                                {data.students > 1 && <span> · {it.wrong} öğrenci yanlış / boş</span>}
                              </>
                            ) : (
                              "Yanlış yapılan soru"
                            )}
                          </span>
                          {it.blocked ? (
                            <span>{BLOCKED[it.blocked]}</span>
                          ) : (
                            <label className="flex cursor-pointer items-center gap-1.5 text-graphite">
                              <input
                                type="checkbox"
                                checked={on}
                                onChange={() => toggle(it.id)}
                                aria-label={`Aynı soruyu kullan: ${it.section} ${it.no}`}
                              />
                              Aynı soruyu kullan
                            </label>
                          )}
                        </div>
                        {it.content ? (
                          <div className="max-h-56 overflow-hidden text-graphite">
                            <QuestionView type={it.type} content={it.content} imageSrc={it.hasImage ? IMG(it.id) : null} answer={it.answer} compact />
                          </div>
                        ) : it.blocked === "missing" ? null : (
                          // eslint-disable-next-line @next/next/no-img-element -- kimlik doğrulamalı görsel
                          <img src={IMG(it.id)} alt="" loading="lazy" className="max-h-56 w-auto bg-white object-contain" />
                        )}
                      </div>
                    );
                  })}
                </div>

                {/* Sağ: havuzdan öneriler */}
                <div className="p-3">
                  {g.candidates.length === 0 ? (
                    <p className="text-[13px] text-lead">
                      {g.topic ? "Bu konuda havuzda başka uygun soru yok." : "Konusu girilmemiş; havuzda benzeri yok."}
                    </p>
                  ) : (
                    <div>
                      <div className="mb-2 flex flex-wrap items-center justify-between gap-2 text-xs text-lead">
                        <span>
                          <b className="num text-graphite">{g.candidates.length}</b> öneri
                          {unseenCount > 0 && <span> · {unseenCount} görülmedi</span>}
                        </span>
                        <button type="button" className="font-medium text-graphite hover:underline" onClick={() => pickForGroup(g.key)}>
                          Bu konudan {quickCount} soru seç
                        </button>
                      </div>
                      <ul className="space-y-2">
                        {shown.map((c) => {
                          const on = selectedSet.has(c.id);
                          const diffGrade = c.grade && g.grade && c.grade !== g.grade;
                          return (
                            <li key={c.id}>
                              <label className={`flex cursor-pointer gap-2 rounded-md p-2 ring-1 ${on ? "ring-2 ring-ink" : "ring-rule"}`}>
                                <input type="checkbox" checked={on} onChange={() => toggle(c.id)} className="mt-0.5" />
                                <span className="min-w-0 flex-1">
                                  <span className="mb-1 flex flex-wrap items-center gap-1.5 text-xs text-lead">
                                    <span className={`badge ${MATCH_BADGE[c.match]}`} title={PRACTICE_MATCH_KINDS[c.match].hint}>
                                      {PRACTICE_MATCH_KINDS[c.match].label}
                                    </span>
                                    {c.type !== "MC" && <span>{QUESTION_TYPES[c.type as QuestionType]?.short}</span>}
                                    {diffGrade && <span className="badge bg-paper text-lead">{c.grade}</span>}
                                    {c.seen ? (
                                      <span className="font-semibold text-amber-700">sınıf daha önce gördü</span>
                                    ) : c.uses > 0 ? (
                                      <span>{c.uses}× kullanıldı</span>
                                    ) : (
                                      <span>hiç kullanılmadı</span>
                                    )}
                                  </span>
                                  <span className="block max-h-40 overflow-hidden text-graphite">
                                    {c.cut ? (
                                      // eslint-disable-next-line @next/next/no-img-element -- kimlik doğrulamalı görsel
                                      <img src={IMG(c.id)} alt="" loading="lazy" className="max-h-36 w-auto bg-white object-contain" />
                                    ) : (
                                      <QuestionView type={c.type} content={{ stem: c.stem, options: c.options }} imageSrc={c.hasImage ? IMG(c.id) : null} answer={c.answer} compact />
                                    )}
                                  </span>
                                </span>
                              </label>
                            </li>
                          );
                        })}
                      </ul>
                      {(hidden > 0 || (isOpen && g.candidates.length > INITIAL_CANDIDATES)) && (
                        <button
                          type="button"
                          className="mt-2 text-xs font-medium text-lead hover:text-graphite"
                          onClick={() => toggleExpand(g.key)}
                        >
                          {hidden > 0 ? `Aynı konudan +${hidden} soru daha göster` : "Daha az göster"}
                        </button>
                      )}
                    </div>
                  )}
                </div>
              </div>
            </li>
          );
        })}
      </ol>

      <div className="sticky bottom-0 mt-4 flex flex-wrap items-center gap-2 border-t border-rule bg-surface py-3">
        {sel.length > 0 ? (
          <>
            <Link href={buildHref("worksheet")} className="btn-secondary">Çalışma kağıdı hazırla ({sel.length})</Link>
            <Link href={buildHref("exam")} className="btn-secondary">Deneme hazırla ({sel.length})</Link>
            <button type="button" className="btn-primary" onClick={() => setBundleOpen(true)}>İkisini birden oluştur</button>
          </>
        ) : (
          <>
            <span className="btn-secondary pointer-events-none opacity-50">Çalışma kağıdı hazırla</span>
            <span className="btn-secondary pointer-events-none opacity-50">Deneme hazırla</span>
            <span className="btn-primary pointer-events-none opacity-50">İkisini birden oluştur</span>
          </>
        )}
        <span className="text-xs text-lead">
          {sel.length > 0
            ? `${selectedWrongs.length} yanlış · ${selectedCandidates.length} havuz önerisi seçili. Ders bölümleri korunur; öğrenciye kendiliğinden bir şey gitmez.`
            : "Aynı soruları veya aynı konudan havuz önerilerini işaretleyip çalışma kağıdı, deneme ya da ikisini birden hazırlayın."}
        </span>
      </div>

      <PracticeBundleDrawer
        open={bundleOpen}
        onClose={() => setBundleOpen(false)}
        examName={data.exam.name}
        student={data.student}
        courseId={data.exam.courseId}
        selectedWrongs={selectedWrongs}
        selectedCandidates={selectedCandidates}
        allSelected={sel}
        infoById={infoById}
      />
    </div>
  );
}
