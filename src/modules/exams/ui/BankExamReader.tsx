import { useEffect, useRef, useState } from "react";
import { answerLabel, DIFFICULTY, QUESTION_TYPES, type QuestionType } from "@/modules/question-bank";
import CutImage from "@/modules/question-bank/ui/CutImage";
import QuestionView from "@/modules/question-bank/ui/QuestionView";
import Drawer from "@/shared/ui/Drawer";
import { bankTopicName, gradeName, IMG } from "./bankExam";
import { ClashNote } from "./BankExamParts";
import type { BankExamBuilderState } from "./useBankExamBuilder";

/**
 * Soruyu büyük gösteren yan panel: önceki / sonraki ile listede gezilir, soru buradan eklenir ya da çıkarılır.
 * Gezilen liste panel açılırken sabitlenir; ekleme / çıkarma sırasında soru elden kaymaz.
 */
export default function BankExamReader({ b }: { b: BankExamBuilderState }) {
  const { reading, setReading, byId, where, nearChosen, add, remove, sec, secs, room, course } = b;
  const [zoom, setZoom] = useState(125);
  const top = useRef<HTMLDivElement>(null);
  const id = reading?.id;
  const at = reading ? reading.ids.indexOf(reading.id) : -1;
  const prev = reading?.ids[at - 1];
  const next = reading?.ids[at + 1];

  useEffect(() => {
    if (!id) return;
    // Yeni soru baştan okunsun
    top.current?.scrollIntoView({ block: "end" });
    const onKey = (e: KeyboardEvent) => {
      if (e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return;
      const to = e.key === "ArrowLeft" ? prev : e.key === "ArrowRight" ? next : undefined;
      if (!to) return;
      e.preventDefault();
      setReading((r) => r && { ...r, id: to });
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [id, prev, next, setReading]);

  const q = id ? byId.get(id) : undefined;
  if (!reading || !q) return null;
  const go = (to: string | undefined) => to && setReading({ ...reading, id: to });
  const place = where.get(q.id);
  const topic = bankTopicName(q);

  return (
    <Drawer
      open
      title="Soru"
      size="wide"
      initialFocus="close"
      onClose={() => setReading(null)}
      footer={
        <>
          <button type="button" className="btn-secondary" disabled={!prev} onClick={() => go(prev)} title="Sol ok tuşu">Önceki</button>
          <span className="num text-[13px] text-lead" role="status">{at + 1} / {reading.ids.length}</span>
          <button type="button" className="btn-secondary" disabled={!next} onClick={() => go(next)} title="Sağ ok tuşu">Sonraki</button>
          <span className="ml-auto flex items-center gap-2">
            {place ? (
              <>
                <span className="text-[13px] font-semibold text-emerald-800">✓ {place}</span>
                <button type="button" className="btn-secondary" onClick={() => remove(q.id)}>Çıkar</button>
              </>
            ) : (
              <button type="button" className="btn-primary" onClick={() => add([q.id])}>+ Ekle{secs.length > 1 && ` → ${sec.name}`}</button>
            )}
          </span>
        </>
      }
    >
      <div ref={top} />
      <div className="mb-3 flex items-start justify-between gap-3">
        <div className="min-w-0 text-sm">
          <p className="font-semibold wrap-break-word">{[q.subject, q.grade && gradeName(q.grade), topic].filter(Boolean).join(" · ")}</p>
          <p className="text-[13px] text-lead">
            {QUESTION_TYPES[q.type as QuestionType]?.label ?? q.type} · {DIFFICULTY[q.difficulty]}
            {room && course && q.classIds.includes(room)
              ? <span className="font-semibold text-amber-700"> · {course.classroomName} gördü</span>
              : q.uses > 0 && <span className="text-amber-700"> · {q.uses} kez kullanıldı</span>}
          </p>
        </div>
        <div className="flex shrink-0 items-center rounded-md border border-rule" role="group" aria-label="Yazı boyutu">
          <button type="button" aria-label="Küçült" disabled={zoom === 75} onClick={() => setZoom(zoom - 25)} className="size-9 rounded-l-md text-lg hover:bg-mist disabled:opacity-40">−</button>
          <output className="num min-w-12 text-center text-xs">{zoom}%</output>
          <button type="button" aria-label="Büyüt" disabled={zoom === 200} onClick={() => setZoom(zoom + 25)} className="size-9 rounded-r-md text-lg hover:bg-mist disabled:opacity-40">+</button>
        </div>
      </div>
      <div key={q.id} className="leading-relaxed">
        {q.content ? (
          <QuestionView type={q.type} content={q.content} imageSrc={q.hasImage ? IMG(q.id) : null} answer={q.answer} narrow detailZoom={zoom} />
        ) : (
          // Kesilmiş soru %125'te panelin tam genişliğindedir; daha fazlasında yana kaydırılır
          <div className="overflow-x-auto"><CutImage src={IMG(q.id)} alt={`${q.subject} sorusu`} zoom={zoom * 0.8} /></div>
        )}
      </div>
      <p className="mt-4 border-t border-rule pt-2 text-sm">
        <span className="text-lead">Cevap </span>
        <b dir="auto" className="wrap-break-word">{answerLabel(q.type, q.answer) || "Girilmemiş"}</b>
      </p>
      <ClashNote near={nearChosen(q.id)} where={where} pool />
    </Drawer>
  );
}
