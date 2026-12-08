import { notFound } from "next/navigation";
import { myTicket } from "@/modules/support/server";
import TicketThread from "@/modules/support/ui/TicketThread";
import { PageHeader } from "@/shared/ui/kurum";
import { NoRequester, requesterOrNotice } from "../RequesterGate";

export const dynamic = "force-dynamic";

export default async function TicketPage({ params }: { params: Promise<{ id: string }> }) {
  if (!(await requesterOrNotice())) return <NoRequester />;
  const ticket = await myTicket((await params).id);
  if (!ticket) notFound();
  return (
    <div className="mx-auto max-w-6xl px-4 py-6 sm:px-6">
      <PageHeader title={ticket.subject} back={{ href: "/destek", label: "Destek" }} />
      <TicketThread ticket={ticket} side="requester" />
    </div>
  );
}
