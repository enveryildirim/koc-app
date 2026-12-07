import { useState } from "react";
import { ANSWERS, DIFFICULTY, type QuestionPatch } from "../index";
import { COGNITIVE_LEVELS } from "@/shared/cognitive";
import Drawer from "@/shared/ui/Drawer";
import { gradeLabel, type BulkResult, type GridItem } from "./gridShared";

const EMPTY_BULK = { subject: "", topic: "", grade: "", difficulty: "", level: "", answer: "" };

/** Seçili soruların bilgilerini birlikte değiştirme paneli: yalnız doldurulan alanlar değişir. */
export default function BulkEditDrawer({
  open,
  ids,
  chosen,
  subjects,
  topics,
  grades,
  busy,
  msg,
  setMsg,
  send,
  onClose,
}: {
  open: boolean;
  /** Seçili soruların kimlikleri */
  ids: string[];
  /** Seçili soruların bu sayfadaki kayıtları */
  chosen: GridItem[];
  subjects: string[];
  topics: Record<string, string[]>;
  grades: string[];
  busy: boolean;
  msg: { ok: boolean; text: string } | null;
  setMsg: (m: { ok: boolean; text: string } | null) => void;
  send: (method: "PATCH", ids: string[], set: QuestionPatch) => Promise<BulkResult | false>;
  onClose: () => void;
}) {
  const [bulk, setBulk] = useState(EMPTY_BULK);

  async function applyBulk() {
    const set: QuestionPatch = {};
    const changes: string[] = [];
    const put = <K extends keyof QuestionPatch>(k: K, v: QuestionPatch[K], label: string) => {
      set[k] = v;
      changes.push(label);
    };
    if (bulk.subject) put("subject", bulk.subject, `ders: ${bulk.subject}`);
    if (bulk.grade) put("grade", bulk.grade, `düzey: ${gradeLabel(bulk.grade)}`);
    if (bulk.topic) put("topic", bulk.topic, `konu: ${bulk.topic}`);
    if (bulk.difficulty) put("difficulty", Number(bulk.difficulty), `zorluk: ${DIFFICULTY[Number(bulk.difficulty)]}`);
    if (bulk.level) put("level", bulk.level, `bilişsel düzey: ${bulk.level}`);
    if (bulk.answer) put("answer", bulk.answer, `doğru cevap: ${bulk.answer}`);
    if (!changes.length) return setMsg({ ok: false, text: "Değiştirmek istediğiniz alanı seçin." });
    const r = await send("PATCH", ids, set);
    if (r) {
      const skipped = r.skipped ? `; ${r.skipped} soru test olmadığı için cevabı değişmedi` : "";
      setMsg({ ok: true, text: `${r.updated} soru güncellendi (${changes.join(", ")})${skipped}.` });
      setBulk(EMPTY_BULK);
      onClose();
    }
  }

  // Seçili soruların şimdiki ders · sınıf durumu (panelde "şu an" satırı) ve ortak ders (konu listesi için)
  const now = new Map<string, number>();
  for (const i of chosen) {
    const k = [i.subject, i.grade && gradeLabel(i.grade)].filter(Boolean).join(" · ");
    now.set(k, (now.get(k) ?? 0) + 1);
  }
  const nowGroups = [...now];
  const commonSubject = new Set(chosen.map((i) => i.subject)).size === 1 ? chosen[0].subject : "";
  const topicSubject = bulk.subject || commonSubject;
  const topicOptions = topicSubject ? topics[topicSubject] ?? [] : [];
  const field = (k: keyof typeof EMPTY_BULK) => ({ value: bulk[k], onChange: (e: React.ChangeEvent<HTMLSelectElement>) => setBulk({ ...bulk, [k]: e.target.value }) });

  return (
    <Drawer
      open={open}
      title={`Seçili ${ids.length} sorunun bilgilerini değiştir`}
      onClose={onClose}
      footer={
        <>
          <button type="button" className="btn-primary" disabled={busy || !Object.values(bulk).some(Boolean)} onClick={applyBulk}>
            {ids.length} soruda değiştir
          </button>
          <button
            type="button"
            className="btn-secondary"
            onClick={() => {
              onClose();
              setBulk(EMPTY_BULK);
            }}
          >
            Vazgeç
          </button>
        </>
      }
    >
      <div className="space-y-3 text-sm">
        <p className="text-lead">Yalnızca seçtiğiniz alanlar değişir; “değiştirme” olarak bıraktıklarınız her soruda olduğu gibi kalır.</p>
        {nowGroups.length > 0 && (
          <p className="rounded-md bg-mist/60 px-3 py-2 text-[13px]">
            <span className="text-lead">Şu an: </span>
            {nowGroups.map(([k, n]) => `${k} (${n} soru)`).join(", ")}
          </p>
        )}
        <label className="block">
          <span className="text-xs text-lead">Ders</span>
          <select className="input" {...field("subject")} onChange={(e) => setBulk({ ...bulk, subject: e.target.value, topic: "" })}>
            <option value="">— değiştirme —</option>
            {subjects.map((s) => <option key={s} value={s}>{s}</option>)}
          </select>
        </label>
        <label className="block">
          <span className="text-xs text-lead">Düzey</span>
          <select className="input" {...field("grade")}>
            <option value="">— değiştirme —</option>
            {grades.map((g) => <option key={g} value={g}>{gradeLabel(g)}</option>)}
          </select>
        </label>
        <label className="block">
          <span className="text-xs text-lead">Konu {topicSubject && <span className="text-lead/80">({topicSubject} müfredatı ve havuzu)</span>}</span>
          <select className="input" {...field("topic")} disabled={!topicSubject}>
            <option value="">{topicSubject ? "— değiştirme —" : "Seçili soruların dersi farklı: önce ders seçin"}</option>
            {topicOptions.map((t) => <option key={t} value={t}>{t}</option>)}
          </select>
        </label>
        <div className="grid grid-cols-2 gap-3">
          <label className="block">
            <span className="text-xs text-lead">Zorluk</span>
            <select className="input" {...field("difficulty")}>
              <option value="">— değiştirme —</option>
              {Object.entries(DIFFICULTY).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
            </select>
          </label>
          <label className="block">
            <span className="text-xs text-lead">Bilişsel düzey</span>
            <select className="input" {...field("level")}>
              <option value="">— değiştirme —</option>
              {COGNITIVE_LEVELS.map((l) => <option key={l} value={l}>{l}</option>)}
            </select>
          </label>
        </div>
        <label className="block">
          <span className="text-xs text-lead">Doğru cevap <span className="text-lead/80">(yalnız çoktan seçmeli sorulara uygulanır)</span></span>
          <select className="input" {...field("answer")}>
            <option value="">— değiştirme —</option>
            {ANSWERS.map((a) => <option key={a} value={a}>{a}</option>)}
          </select>
        </label>
        {msg && !msg.ok && <p className="text-red-700">{msg.text}</p>}
      </div>
    </Drawer>
  );
}
