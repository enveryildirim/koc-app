"use client";
import { useCallback, useEffect, useState } from "react";
import type { OutcomeRow } from "@/modules/curriculum";
import { useLeaveWarning } from "@/shared/ui/useLeaveWarning";
import CommonFields from "./CommonFields";
import PasteSplitter from "./PasteSplitter";
import SingleWriter from "./SingleWriter";
import { DEFAULT_COMMON, loadCommon, saveCommon, type Common, type EditItem } from "./writerShared";

export type { EditItem } from "./writerShared";

type Props = {
  subjects: string[];
  topics: Record<string, string[]>;
  grades: string[];
  /** Müfredat satırları: konu önerisi ve kazanım bağı için */
  outcomes?: OutcomeRow[];
  edit?: EditItem | null;
  initialMode?: "single" | "paste";
  /** Yeni soruda önceden seçili ders (ör. deneme hazırlığında açık ders) */
  initialSubject?: string;
  /** "Kaydet ve dön" hedefi (iş akışından açıldıysa) */
  returnTo?: string;
};

/** Soru yazma: tek tek (önizlemeli) ya da metni yapıştırıp sorulara bölerek. Ortak etiketler (ders, düzey, konu…) hatırlanır. */
export default function QuestionWriter({ subjects, topics, grades, outcomes = [], edit, initialMode = "single", initialSubject, returnTo }: Props) {
  const [common, setCommonState] = useState<Common>(() =>
    edit ? { ...DEFAULT_COMMON, subject: edit.subject, topic: edit.topic, grade: edit.grade, difficulty: edit.difficulty, level: edit.level, sourceNote: edit.sourceNote } : DEFAULT_COMMON,
  );
  useEffect(() => {
    if (!edit) setCommonState({ ...loadCommon(), ...(initialSubject ? { subject: initialSubject } : {}) });
  }, [edit, initialSubject]);
  const setCommon = (p: Partial<Common>) =>
    setCommonState((c) => {
      const n = { ...c, ...p };
      if (!edit) saveCommon(n);
      return n;
    });
  const [mode, setMode] = useState<"single" | "paste">(edit ? "single" : initialMode);
  // İki sekme de açık tutulur: sekme değişince yazılan silinmez. Çıkış uyarısı ikisi için tektir.
  const [unsaved, setUnsaved] = useState({ single: false, paste: false });
  const [initialCommon] = useState(common);
  const setSingleUnsaved = useCallback((on: boolean) => setUnsaved((u) => ({ ...u, single: on })), []);
  const setPasteUnsaved = useCallback((on: boolean) => setUnsaved((u) => ({ ...u, paste: on })), []);
  const [done, setDone] = useState(false);
  const tagsChanged = !!edit && JSON.stringify(common) !== JSON.stringify(initialCommon);
  useLeaveWarning(!done && (unsaved.single || unsaved.paste || tagsChanged), "Yazdığınız soru kaydedilmedi. Sayfadan çıkarsanız silinir. Çıkılsın mı?");

  return (
    <div>
      <CommonFields common={common} setCommon={setCommon} subjects={subjects} topics={topics} grades={grades} outcomes={outcomes} edit={edit} />

      {!edit && (
        <div className="mb-3 flex gap-1" role="tablist">
          {([["single", "Tek tek yaz"], ["paste", "Yapıştır ve böl"]] as const).map(([k, l]) => (
            <button key={k} role="tab" aria-selected={mode === k} onClick={() => setMode(k)} className={`rounded-md px-3 py-1 text-[13.5px] ${mode === k ? "bg-graphite font-semibold text-surface" : "text-lead ring-1 ring-rule hover:text-graphite"}`}>
              {l}
            </button>
          ))}
        </div>
      )}

      <div hidden={mode !== "single"}>
        <SingleWriter common={common} setCommon={setCommon} edit={edit} returnTo={returnTo} onUnsaved={setSingleUnsaved} onDone={() => setDone(true)} />
      </div>
      {!edit && <div hidden={mode !== "paste"}><PasteSplitter common={common} onUnsaved={setPasteUnsaved} /></div>}
    </div>
  );
}
