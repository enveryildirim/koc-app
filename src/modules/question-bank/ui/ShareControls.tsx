"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { QUESTION_TYPES, TYPE_ORDER, type QuestionContent } from "../written";

type Command = Record<string, unknown>;
type InitialQuestion = { id: string; subject: string; grade: string; type: string; content: QuestionContent; answer: string; explanation: string };

function useQuestionRequest() {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<{ error?: boolean; text: string }>();
  async function send(id: string | null, body: Command) {
    setBusy(true);
    setFeedback(undefined);
    try {
      const res = await fetch(id ? `/api/sorular/${encodeURIComponent(id)}` : "/api/sorular", {
        method: id ? "PATCH" : "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error ?? "İşlem tamamlanamadı.");
      setFeedback({ text: "Kaydedildi." });
      router.refresh();
      return true;
    } catch (e) {
      setFeedback({ error: true, text: e instanceof Error ? e.message : "İşlem tamamlanamadı." });
      return false;
    } finally {
      setBusy(false);
    }
  }
  return { busy, feedback, send };
}

function Feedback({ feedback }: { feedback: ReturnType<typeof useQuestionRequest>["feedback"] }) {
  return feedback && <p role={feedback.error ? "alert" : "status"} className={`text-xs ${feedback.error ? "text-red-700" : "text-lead"}`}>{feedback.text}</p>;
}

export function PersonalQuestionForm({ initial }: { initial?: InitialQuestion }) {
  const [type, setType] = useState(initial?.type ?? "MC");
  const { busy, feedback, send } = useQuestionRequest();
  return (
    <form className="mt-3 space-y-3" onSubmit={async (e) => {
      e.preventDefault();
      const f = e.currentTarget;
      const data = new FormData(f);
      const ok = await send(initial?.id ?? null, {
        operation: "edit", type, subject: data.get("subject"), grade: data.get("grade"), stem: data.get("stem"),
        options: String(data.get("options") ?? "").split(/\r?\n/).map((value) => value.trim()).filter(Boolean),
        answer: data.get("answer"), explanation: data.get("explanation"),
      });
      if (ok) {
        if (!initial) { f.reset(); setType("MC"); }
        f.closest("details")?.removeAttribute("open");
      }
    }}>
      <div className="grid gap-3 sm:grid-cols-3">
        <label className="label">Ders<input className="input mt-1 w-full" name="subject" defaultValue={initial?.subject} maxLength={60} required /></label>
        <label className="label">Seviye<input className="input mt-1 w-full" name="grade" defaultValue={initial?.grade} maxLength={20} placeholder="Örn. Seviye-2" /></label>
        <label className="label">Soru türü<select className="input mt-1 w-full" value={type} onChange={(e) => setType(e.target.value)}>
          {TYPE_ORDER.map((value) => <option key={value} value={value}>{QUESTION_TYPES[value].label}</option>)}
        </select></label>
      </div>
      <label className="label block">Soru metni<textarea className="input mt-1 w-full" name="stem" defaultValue={initial?.content.stem} maxLength={4000} rows={3} required placeholder={type === "FILL" ? "Boşluk için ___ yazın." : undefined} /></label>
      {type === "MC" && <label className="label block">Şıklar <span className="font-normal text-lead">(her satırda bir şık)</span>
        <textarea className="input mt-1 w-full" name="options" defaultValue={initial?.content.options?.join("\n")} rows={4} required />
      </label>}
      <label className="label block">{type === "OPEN" ? "Örnek cevap" : "Doğru cevap"}
        {type === "TF" ? <select key={type} className="input mt-1 w-full" name="answer" defaultValue={initial?.type === type ? initial.answer : ""}>
          <option value="">Seçin</option><option value="D">Doğru</option><option value="Y">Yanlış</option>
        </select> : <input key={type} className="input mt-1 w-full" name="answer" defaultValue={initial?.type === type ? initial.answer : ""} maxLength={2000}
          placeholder={type === "MC" ? "Örn. B" : type === "FILL" ? "Birden çok cevap için | kullanın" : undefined} />}
      </label>
      <label className="label block">Çözüm notu<textarea className="input mt-1 w-full" name="explanation" defaultValue={initial?.explanation} maxLength={4000} rows={2} /></label>
      <button className="btn-primary" disabled={busy}>Kişisel soruyu kaydet</button>
      <Feedback feedback={feedback} />
    </form>
  );
}

export function PersonalShare({ id, institutionId, scope, pending, sameInstitution, hasSharedItem }: {
  id: string; institutionId: string | null; scope: "Kişisel" | "Kurum" | "Genel"; pending: string | null; sameInstitution: boolean; hasSharedItem: boolean;
}) {
  const { busy, feedback, send } = useQuestionRequest();
  const [target, setTarget] = useState("KURUM");
  return (
    <div className="space-y-2">
      {!pending && institutionId && (!hasSharedItem || (scope === "Kurum" && sameInstitution)) && (
        <form className="flex flex-wrap items-center gap-2" onSubmit={(e) => {
          e.preventDefault();
          void send(id, { operation: "request", institutionId, scope: scope === "Kurum" ? "GENEL" : target });
        }}>
          {scope === "Kişisel" && <select className="input" aria-label="Paylaşım alanı" value={target} onChange={(e) => setTarget(e.target.value)}>
            <option value="KURUM">Kurum</option><option value="GENEL">Genel</option>
          </select>}
          <button className="btn-secondary" disabled={busy}>{scope === "Kurum" ? "Genel paylaşım iste" : "Paylaşım iste"}</button>
        </form>
      )}
      <div className="flex flex-wrap gap-2">
        {pending && <button type="button" className="btn-secondary" disabled={busy} onClick={() => void send(id, { operation: "cancelRequest" })}>İsteği geri çek</button>}
        {hasSharedItem && <button type="button" className="btn-secondary" disabled={busy} onClick={() => {
          if (confirm("Soru, paylaşıldığı havuzlardan kaldırılsın mı?")) void send(id, { operation: "withdrawPersonal" });
        }}>Paylaşımı geri çek</button>}
      </div>
      <Feedback feedback={feedback} />
    </div>
  );
}

export function PublishControls({ id, institutionId, mode, general }: {
  id: string; institutionId: string; mode: "review" | "publication"; general: boolean;
}) {
  const { busy, feedback, send } = useQuestionRequest();
  const [confirmed, setConfirmed] = useState(false);
  const approve = () => send(id, { operation: mode, institutionId, action: mode === "review" ? "approve" : "publish", confirmed });
  const reject = () => send(id, { operation: mode, institutionId, action: mode === "review" ? "reject" : "withdraw" });
  return (
    <div className="space-y-2">
      {(mode === "review" && general || mode === "publication" && !general) && (
        <label className="flex items-start gap-2 text-xs text-lead">
          <input type="checkbox" className="mt-0.5 accent-ink" checked={confirmed} onChange={(e) => setConfirmed(e.target.checked)} />
          <span>Soruyu ve genel paylaşım iznini kontrol ettim.</span>
        </label>
      )}
      <div className="flex flex-wrap gap-2">
        {mode === "review" && <>
          <button type="button" className="btn-primary" disabled={busy || (general && !confirmed)} onClick={() => void approve()}>
            {general ? "Onayla ve yayımla" : "Kurum havuzuna al"}
          </button>
          <button type="button" className="btn-secondary" disabled={busy} onClick={() => void reject()}>İsteği reddet</button>
        </>}
        {mode === "publication" && (general
          ? <button type="button" className="btn-secondary" disabled={busy} onClick={() => void reject()}>Genel yayından kaldır</button>
          : <button type="button" className="btn-secondary" disabled={busy || !confirmed} onClick={() => void approve()}>Genelde yayımla</button>)}
      </div>
      <Feedback feedback={feedback} />
    </div>
  );
}
