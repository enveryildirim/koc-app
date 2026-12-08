"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { fmtDateTime } from "@/shared/date";
import { send } from "@/shared/ui/request";
import { SUPPORT_LIMITS, TICKET_CATEGORIES, TICKET_STATUS, type TicketDetail } from "../index";
import ImagePicker, { acceptImages, useImagePaste } from "./ImagePicker";
import { StatusBadge } from "./TicketList";

/**
 * Talebin yazışması: mesajlar (eskiden yeniye), yanıt formu, kapat / yeniden aç.
 * side: "requester" kurum tarafı, "admin" platform yöneticisi; istekler kendi API'lerine gider.
 */
export default function TicketThread({ ticket, side }: { ticket: TicketDetail; side: "requester" | "admin" }) {
  const router = useRouter();
  const form = useRef<HTMLFormElement>(null);
  const [files, setFiles] = useState<File[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [warning, setWarning] = useState("");
  const base = side === "admin" ? `/api/admin/support/tickets/${ticket.id}` : `/api/support/tickets/${ticket.id}`;
  const closed = ticket.status === "CLOSED";
  const onPaste = useImagePaste((incoming) => {
    const r = acceptImages(files, incoming);
    setFiles(r.files);
    setWarning(r.warning);
  });

  async function reply(close: boolean) {
    const el = form.current;
    if (!el || !el.reportValidity()) return;
    const body = new FormData(el);
    if (close) body.set("close", "1");
    for (const f of files) body.append("images", f);
    setBusy(true);
    setError("");
    const r = await send(`${base}/messages`, "POST", body);
    setBusy(false);
    if (!r.ok) return setError(r.error);
    el.reset();
    setFiles([]);
    setWarning("");
    router.refresh();
  }

  async function setStatus(status: "OPEN" | "CLOSED") {
    setBusy(true);
    setError("");
    const r = await send(base, "PATCH", { status });
    setBusy(false);
    if (!r.ok) return setError(r.error);
    router.refresh();
  }

  return (
    <div className="max-w-3xl space-y-4">
      <dl className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-lead">
        <StatusBadge status={ticket.status} side={side} />
        <div><dt className="inline">Tür: </dt><dd className="inline text-graphite">{TICKET_CATEGORIES[ticket.category]}</dd></div>
        {side === "admin" && (
          <div>
            <dt className="inline">Kurum: </dt>
            <dd className="inline text-graphite">{ticket.institution} · {ticket.requester}{ticket.requesterEmail && ` (${ticket.requesterEmail})`}</dd>
          </div>
        )}
        {side === "requester" && <div><dt className="inline">Açan: </dt><dd className="inline text-graphite">{ticket.requester}</dd></div>}
        <div><dt className="inline">Açıldı: </dt><dd className="inline text-graphite">{fmtDateTime(ticket.createdAt, { dateStyle: "medium", timeStyle: "short" })}</dd></div>
        {ticket.page && (
          <div>
            <dt className="inline">Sayfa: </dt>
            <dd className="inline">
              {side === "requester" ? <Link href={ticket.page} className="text-brand-700 underline">{ticket.page}</Link> : <code className="text-graphite">{ticket.page}</code>}
            </dd>
          </div>
        )}
      </dl>

      <ol className="space-y-3">
        {ticket.messages.map((m) => {
          const mine = side === "admin" ? m.fromAdmin : !m.fromAdmin;
          return (
            <li key={m.id} className={`rounded-lg border px-4 py-3 ${mine ? "border-rule bg-surface" : "border-brand-100 bg-brand-50/40"}`}>
              <div className="mb-1 flex flex-wrap items-baseline justify-between gap-x-3 text-xs text-lead">
                <span className="font-semibold text-graphite">{m.author}</span>
                <time dateTime={m.createdAt}>{fmtDateTime(m.createdAt, { dateStyle: "medium", timeStyle: "short" })}</time>
              </div>
              <p className="text-sm whitespace-pre-wrap break-words text-graphite">{m.body}</p>
              {m.images.length > 0 && (
                <ul className="mt-2 flex flex-wrap gap-2">
                  {m.images.map((key, i) => {
                    const src = `/api/support/tickets/${ticket.id}/images/${key}`;
                    return (
                      <li key={key}>
                        <a href={src} target="_blank" rel="noopener" aria-label={`Ekran görüntüsü ${i + 1} (yeni sekmede aç)`}>
                          {/* eslint-disable-next-line @next/next/no-img-element -- yetkili uç noktadan gelen görsel */}
                          <img src={src} alt="" loading="lazy" width={160} height={112} className="h-28 w-40 rounded-md bg-mist object-cover ring-1 ring-rule hover:ring-graphite" />
                        </a>
                      </li>
                    );
                  })}
                </ul>
              )}
            </li>
          );
        })}
      </ol>

      <form ref={form} onSubmit={(e) => { e.preventDefault(); reply(false); }} onPaste={onPaste} className="space-y-3 border-t border-rule pt-4">
        <label className="label" htmlFor="support-reply">{closed ? "Talep kapandı. Yazarsanız yeniden açılır." : "Yanıtınız"}</label>
        <textarea id="support-reply" name="body" className="input min-h-28 w-full" maxLength={SUPPORT_LIMITS.body} required disabled={busy} />
        <ImagePicker files={files} onChange={setFiles} onWarning={setWarning} disabled={busy} />
        {warning && <p className="text-sm text-amber-700">{warning}</p>}
        {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
        <div className="flex flex-wrap items-center gap-2">
          <button className="btn-primary" disabled={busy}>{busy ? "Gönderiliyor…" : "Gönder"}</button>
          {!closed && <button type="button" className="btn-secondary" disabled={busy} onClick={() => reply(true)}>Gönder ve kapat</button>}
          <span className="ml-auto" />
          {closed
            ? <button type="button" className="btn-secondary" disabled={busy} onClick={() => setStatus("OPEN")}>Yeniden aç</button>
            : <button type="button" className="btn-secondary" disabled={busy} onClick={() => setStatus("CLOSED")}>{side === "admin" ? "Talebi kapat" : "Sorun çözüldü, kapat"}</button>}
        </div>
        <p className="text-xs text-lead">
          {side === "admin"
            ? `Yanıt gönderince durum "${TICKET_STATUS.ANSWERED.admin}" olur; kurum yazarsa yeniden "${TICKET_STATUS.OPEN.admin}" olur.`
            : "Yanıtınız destek ekibine iletilir; yanıt geldiğinde menüdeki Destek bağlantısında sayı görünür."}
        </p>
      </form>
    </div>
  );
}
