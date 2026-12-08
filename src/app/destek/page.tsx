import Link from "next/link";
import { cleanPage } from "@/modules/support";
import { myTickets } from "@/modules/support/server";
import TicketList from "@/modules/support/ui/TicketList";
import { Empty, PageHeader } from "@/shared/ui/kurum";
import { NoRequester, requesterOrNotice } from "./RequesterGate";

export const dynamic = "force-dynamic";

export default async function SupportPage({ searchParams }: { searchParams: Promise<{ from?: string }> }) {
  const requester = await requesterOrNotice();
  if (!requester) return <NoRequester />;
  const from = cleanPage((await searchParams).from);
  const tickets = await myTickets();
  const add = `/destek/yeni${from ? `?from=${encodeURIComponent(from)}` : ""}`;
  return (
    <div className="mx-auto max-w-6xl px-4 py-6 sm:px-6">
      <PageHeader
        title="Destek"
        back={from ? { href: from, label: "Geri" } : undefined}
        sub={requester.owner ? "Kurumunuzdan açılan bütün talepler. Hata bildirin, soru sorun ya da istekte bulunun." : "Açtığınız talepler. Hata bildirin, soru sorun ya da istekte bulunun."}
        actions={<Link href={add} className="btn-primary">Yeni talep</Link>}
      />
      {tickets.length ? <TicketList tickets={tickets} side="requester" href={(id) => `/destek/${id}`} /> : (
        <Empty>Henüz talep yok. Bir sorun yaşarsanız ya da bir şeyi nasıl yapacağınızı bilemezseniz <Link href={add} className="text-brand-700 underline">yeni talep açın</Link>.</Empty>
      )}
    </div>
  );
}
