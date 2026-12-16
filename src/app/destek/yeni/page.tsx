import { cleanPage, isTicketCategory } from "@/modules/support";
import NewTicketForm from "@/modules/support/ui/NewTicketForm";
import { PageHeader } from "@/shared/ui/kurum";
import { NoRequester, requesterOrNotice } from "../RequesterGate";

export const dynamic = "force-dynamic";

export default async function NewTicketPage({ searchParams }: { searchParams: Promise<{ from?: string; category?: string }> }) {
  if (!(await requesterOrNotice())) return <NoRequester />;
  const params = await searchParams;
  const from = cleanPage(params.from);
  return (
    <div className="mx-auto max-w-6xl px-4 py-6 sm:px-6">
      <PageHeader title="Yeni destek talebi" back={{ href: `/destek${from ? `?from=${encodeURIComponent(from)}` : ""}`, label: "Destek" }} sub="Talebiniz platform yöneticisine iletilir; yanıtlar bu talebin içinde görünür." />
      <NewTicketForm page={from} initial={isTicketCategory(params.category) ? params.category : undefined} />
    </div>
  );
}
