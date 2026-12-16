"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { send } from "@/shared/ui/request";
import { SUPPORT_LIMITS, TICKET_CATEGORIES, type TicketCategory } from "../index";
import ImagePicker, { acceptImages, useImagePaste } from "./ImagePicker";

const HINTS: Record<TicketCategory, string> = {
  BUG: "Ne yapıyordunuz, ne olmasını bekliyordunuz, ne oldu? Ekran görüntüsü çok yardımcı olur.",
  QUESTION: "Neyi nasıl yapacağınızı sorun; hangi ekranda olduğunuzu yazın.",
  REQUEST: "Hangi işi kolaylaştırmak istiyorsunuz? Bugün nasıl yapıyorsunuz?",
};

/**
 * Yeni destek talebi. page: talebin açıldığı sayfa (destek bağlantısı ekler); initial: önceden seçili tür (ör. kurum
 * özetindeki "İstek yazın" bağlantısı). Kaydedince talebin yazışmasına gider.
 */
export default function NewTicketForm({ page, initial = "QUESTION" }: { page: string; initial?: TicketCategory }) {
  const router = useRouter();
  const [category, setCategory] = useState<TicketCategory>(initial);
  const [files, setFiles] = useState<File[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [warning, setWarning] = useState("");
  const onPaste = useImagePaste((incoming) => {
    const r = acceptImages(files, incoming);
    setFiles(r.files);
    setWarning(r.warning);
  });

  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const body = new FormData(e.currentTarget);
    body.set("category", category);
    body.set("page", page);
    for (const f of files) body.append("images", f);
    setBusy(true);
    setError("");
    const r = await send<{ id: string }>("/api/support/tickets", "POST", body);
    if (!r.ok) {
      setBusy(false);
      return setError(r.error);
    }
    router.push(`/destek/${r.data.id}`);
  }

  return (
    <form onSubmit={submit} onPaste={onPaste} className="max-w-2xl space-y-4">
      <fieldset>
        <legend className="label">Talep türü</legend>
        <div className="flex flex-wrap gap-1" role="radiogroup">
          {(Object.keys(TICKET_CATEGORIES) as TicketCategory[]).map((k) => (
            <button key={k} type="button" role="radio" aria-checked={category === k} aria-current={category === k ? "page" : undefined}
              className="tab" onClick={() => setCategory(k)}>{TICKET_CATEGORIES[k]}</button>
          ))}
        </div>
      </fieldset>
      <div>
        <label className="label" htmlFor="support-subject">Konu</label>
        <input id="support-subject" name="subject" className="input w-full" maxLength={SUPPORT_LIMITS.subject} required
          placeholder={category === "BUG" ? "Ör. Yoklama kaydedilmiyor" : category === "REQUEST" ? "Ör. Ödevleri Excel'e aktarma" : "Ör. Deneme sonucunu nasıl düzeltirim?"} />
      </div>
      <div>
        <label className="label" htmlFor="support-body">Mesaj</label>
        <textarea id="support-body" name="body" className="input min-h-40 w-full" maxLength={SUPPORT_LIMITS.body} required placeholder={HINTS[category]} />
      </div>
      <ImagePicker files={files} onChange={setFiles} onWarning={setWarning} disabled={busy} />
      {warning && <p className="text-sm text-amber-700">{warning}</p>}
      {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
      {page && <p className="text-xs text-lead">Talep, geldiğiniz sayfayla birlikte gönderilir: <code>{page}</code></p>}
      <button className="btn-primary" disabled={busy}>{busy ? "Gönderiliyor…" : "Talebi gönder"}</button>
    </form>
  );
}
