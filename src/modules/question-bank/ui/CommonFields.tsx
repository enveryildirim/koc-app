"use client";
import { COGNITIVE_LEVELS } from "@/shared/cognitive";
import { matchOutcome, normGrade, subjectKey, type OutcomeRow } from "@/modules/curriculum";
import { DIFFICULTY } from "../index";
import type { Common, EditItem } from "./writerShared";

type Props = {
  common: Common;
  setCommon: (p: Partial<Common>) => void;
  subjects: string[];
  topics: Record<string, string[]>;
  grades: string[];
  outcomes: OutcomeRow[];
  edit?: EditItem | null;
};

/** Ortak etiketler: ders, düzey, konu, zorluk, bilişsel düzey, kaynak; konu müfredata bağlanıyorsa kazanımı gösterir. */
export default function CommonFields({ common, setCommon, subjects, topics, grades, outcomes, edit }: Props) {
  // Ders ve düzey seçiliyse önce o setin müfredat konuları (sırasıyla), sonra havuzdaki diğer adlar
  // Ders adları yazılışça farklı olabilir ("Kur'ân-ı Kerîm" / "Kuranı Kerim"): anahtarla karşılaştırılır
  const sk = subjectKey(common.subject);
  const setTopics = outcomes.filter((o) => subjectKey(o.subject) === sk && (!common.grade || o.grade === normGrade(common.grade))).map((o) => o.topic);
  const known = Object.entries(topics).filter(([s]) => subjectKey(s) === sk).flatMap(([, l]) => l);
  const topicList = [...new Set([...setTopics, ...(common.subject ? known : Object.values(topics).flat())])];
  const linked = matchOutcome(outcomes, common);
  const hasSet = !!sk && outcomes.some((o) => subjectKey(o.subject) === sk);

  return (
    <div className="card mb-3 flex flex-wrap items-end gap-2 px-3 py-2.5">
      <label className="w-40">
        <span className="text-xs text-lead">Ders</span>
        <input className="input" list="qw-subjects" value={common.subject} onChange={(e) => setCommon({ subject: e.target.value })} placeholder="Seçin ya da yazın" />
      </label>
      <label>
        <span className="text-xs text-lead">Düzey</span>
        <select className="input" value={common.grade} onChange={(e) => setCommon({ grade: e.target.value })}>
          <option value="">—</option>
          {grades.map((g) => <option key={g} value={g}>{/^\d+$/.test(g) ? `${g}. sınıf` : g}</option>)}
        </select>
      </label>
      <label className="min-w-48 flex-1">
        <span className="text-xs text-lead">Konu</span>
        <input className="input" list="qw-topics" value={common.topic} onChange={(e) => setCommon({ topic: e.target.value })} placeholder={topicList.length ? "Müfredattan seçin" : "İsteğe bağlı"} />
      </label>
      <label>
        <span className="text-xs text-lead">Zorluk</span>
        <select className="input" value={common.difficulty} onChange={(e) => setCommon({ difficulty: Number(e.target.value) })}>
          {Object.entries(DIFFICULTY).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
        </select>
      </label>
      <label>
        <span className="text-xs text-lead">Bilişsel düzey</span>
        <select className="input" value={common.level} onChange={(e) => setCommon({ level: e.target.value })}>
          <option value="">—</option>
          {COGNITIVE_LEVELS.map((l) => <option key={l} value={l}>{l}</option>)}
        </select>
      </label>
      <label className="w-56">
        <span className="text-xs text-lead">Kaynak <span className="text-lead">(isteğe bağlı)</span></span>
        <input className="input" maxLength={200} value={common.sourceNote} onChange={(e) => setCommon({ sourceNote: e.target.value })} placeholder="Ör. X Yayınları, s. 42 · kendi sorumuz" />
      </label>
      <datalist id="qw-subjects">{subjects.map((s) => <option key={s} value={s} />)}</datalist>
      <datalist id="qw-topics">{topicList.map((s) => <option key={s} value={s} />)}</datalist>
      <p className="w-full text-xs text-lead">
        {linked ? (
          <span className="text-graphite">
            Kazanım: {linked.code && <b>{linked.code} </b>}
            {linked.outcome || linked.topic}
          </span>
        ) : common.topic.trim() && hasSet ? (
          <span className="text-amber-700">Bu konu müfredatta {common.grade ? "bu düzey için " : ""}yok; kazanım bağlanmaz. Listeden seçebilirsiniz.</span>
        ) : null}
        {(linked || (common.topic.trim() && hasSet)) && !edit ? " · " : ""}
        {!edit && "Bu bilgiler kaydettiğiniz her soruya yazılır ve bir sonraki soru için hatırlanır."}
      </p>
    </div>
  );
}
