import Link from "next/link";
import { fmtDateTime } from "@/shared/date";
import { td, th } from "@/shared/ui/kurum";
import { TICKET_CATEGORIES, TICKET_STATUS, type TicketStatus, type TicketSummary } from "../index";

export function StatusBadge({ status, side }: { status: TicketStatus; side: "requester" | "admin" }) {
  const s = TICKET_STATUS[status];
  return <span className={`badge ${s.tone}`}>{s[side]}</span>;
}

/**
 * Talep listesi (tablo). Okunmamış yanıtı olan talep kalın yazılır ve "Yeni yanıt" işareti alır.
 * href: talebin adresi (kurum tarafı /destek/…, yönetici /admin/destek/…).
 */
export default function TicketList({ tickets, side, href }: { tickets: TicketSummary[]; side: "requester" | "admin"; href: (id: string) => string }) {
  return (
    <div className="overflow-x-auto rounded-lg bg-surface ring-1 ring-rule">
      <table className="w-full text-sm">
        <thead className="border-b border-rule">
          <tr>
            <th className={th}>Konu</th>
            <th className={th}>Tür</th>
            {side === "admin" && <th className={th}>Kurum</th>}
            <th className={th}>Açan</th>
            <th className={th}>Durum</th>
            <th className={`${th} text-right`}>Son yazışma</th>
          </tr>
        </thead>
        <tbody>
          {tickets.map((t) => (
            <tr key={t.id} className="border-b border-rule last:border-0 hover:bg-mist/50">
              <td className={`${td} max-w-md`}>
                <Link href={href(t.id)} className={`block truncate hover:underline ${t.unread ? "font-semibold text-graphite" : "text-graphite"}`}>
                  {t.subject}
                </Link>
                {t.preview && <div className="truncate text-xs text-lead">{t.preview}</div>}
              </td>
              <td className={`${td} whitespace-nowrap text-lead`}>{TICKET_CATEGORIES[t.category]}</td>
              {side === "admin" && <td className={`${td} whitespace-nowrap`}>{t.institution}</td>}
              <td className={`${td} whitespace-nowrap text-lead`}>{t.requester}</td>
              <td className={`${td} whitespace-nowrap`}>
                <span className="inline-flex items-center gap-2">
                  <StatusBadge status={t.status} side={side} />
                  {t.unread && <span className="badge badge-plain bg-brand-50 text-brand-700">{side === "admin" ? "Yeni mesaj" : "Yeni yanıt"}</span>}
                </span>
              </td>
              <td className={`${td} num text-right whitespace-nowrap text-lead`}>
                <time dateTime={t.lastMessageAt}>{fmtDateTime(t.lastMessageAt, { dateStyle: "short", timeStyle: "short" })}</time>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
