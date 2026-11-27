import { redirect } from "next/navigation";
import { getSession } from "@/modules/identity/server";
import { mayReviewShares } from "@/modules/question-bank/server";
import SharedQuestionViews from "@/modules/question-bank/ui/SharedQuestionViews";
import { BANK_TABS, bankHref, type BankSearch, type BankView } from "@/modules/question-bank/ui/QuestionBankTabs";

export const dynamic = "force-dynamic";

export default async function Page({ searchParams }: { searchParams: Promise<BankSearch> }) {
  const session = await getSession();
  if (!session) redirect("/giris");
  const search = await searchParams;
  const managed = mayReviewShares(session);
  const requested = BANK_TABS.find(({ key }) => key === search.gorunum)?.key;
  const preferred = requested ?? (managed || !session.account ? "kurum" : "kisisel");
  const view: BankView = search.gorunum === "inceleme" && managed ? "inceleme" : preferred;
  const visibleView = view === "kisisel" && !session.account ? "kurum" : view;
  if (managed) {
    const filters: Record<string, string> = {};
    if (typeof search.ders === "string" && search.ders) filters.ders = search.ders;
    if (typeof search.seviye === "string" && search.seviye) filters.seviye = search.seviye;
    if (visibleView !== "kurum" && typeof search.sayfa === "string" && search.sayfa) filters.sayfa = search.sayfa;
    redirect(bankHref(visibleView, true, filters));
  }
  return <SharedQuestionViews session={session} search={search} view={visibleView} />;
}
