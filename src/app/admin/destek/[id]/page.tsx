import { notFound } from "next/navigation";
import { requireAdmin } from "@/modules/identity/server";
import { ticketForAdmin } from "@/modules/support/server";
import TicketThread from "@/modules/support/ui/TicketThread";
import { PageHeader } from "@/shared/ui/kurum";
import AdminTabs from "../../AdminTabs";

export const dynamic = "force-dynamic";

export default async function AdminTicketPage({ params }: { params: Promise<{ id: string }> }) {
  await requireAdmin();
  const ticket = await ticketForAdmin((await params).id);
  if (!ticket) notFound();
  return (
    <div className="mx-auto max-w-6xl px-4 py-6 sm:px-6">
      <AdminTabs active="support" />
      <PageHeader title={ticket.subject} back={{ href: "/admin/destek", label: "Talepler" }} />
      <TicketThread ticket={ticket} side="admin" />
    </div>
  );
}
