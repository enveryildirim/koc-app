import { ADMIN_FILTERS, isAdminFilter, type AdminFilter } from "@/modules/support";
import { requireAdmin } from "@/modules/identity/server";
import { ticketsForAdmin } from "@/modules/support/server";
import TicketList from "@/modules/support/ui/TicketList";
import { Empty, PageHeader } from "@/shared/ui/kurum";
import Link from "next/link";
import AdminTabs from "../AdminTabs";

export const dynamic = "force-dynamic";

export default async function AdminSupportPage({ searchParams }: { searchParams: Promise<{ status?: string }> }) {
  await requireAdmin();
  const raw = (await searchParams).status;
  const filter: AdminFilter = isAdminFilter(raw) ? raw : "open";
  const { tickets, counts } = await ticketsForAdmin(filter);
  return (
    <div className="mx-auto max-w-6xl px-4 py-6 sm:px-6">
      <AdminTabs active="support" />
      <PageHeader title="Destek talepleri" sub="Kurumların hata bildirimleri, soruları ve istekleri. Yanıt bekleyenler önce." />
      <div className="mb-3 flex flex-wrap gap-1">
        {(Object.keys(ADMIN_FILTERS) as AdminFilter[]).map((k) => (
          <Link key={k} href={k === "open" ? "/admin/destek" : `/admin/destek?status=${k}`} aria-current={k === filter ? "page" : undefined} className="tab">
            {ADMIN_FILTERS[k]} <span className="num ml-1 opacity-75">{counts[k]}</span>
          </Link>
        ))}
      </div>
      {tickets.length ? <TicketList tickets={tickets} side="admin" href={(id) => `/admin/destek/${id}`} /> : (
        <Empty>{filter === "open" ? "Yanıt bekleyen talep yok." : "Bu süzgeçte talep yok."}</Empty>
      )}
    </div>
  );
}
