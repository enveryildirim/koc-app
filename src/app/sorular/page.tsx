import { redirect } from "next/navigation";
import { getSession } from "@/modules/identity/server";
import { mayReviewShares } from "@/modules/question-bank/server";
import SharedQuestionViews from "@/modules/question-bank/ui/SharedQuestionViews";
import { BANK_TABS, bankHref, type BankSearch, type BankView } from "@/modules/question-bank/ui/QuestionBankTabs";

export const dynamic = "force-dynamic";

export default async function Page({ searchParams }: { searchParams: Promise<BankSearch> }) {
  const session = await getSession();
  if (!session) redirect("/giris");
  // Kişisel linkle giren öğretmen ve etüt mesulü soru havuzunu kullanmaz; kendi ekranına döner
  if (session.staff) redirect(session.staff.role === "TEACHER" ? "/ogretmen" : "/kurum");
  const search = await searchParams;
  const managed = mayReviewShares(session);
  const requested = BANK_TABS.find(({ key }) => key === search.view)?.key;
  const preferred = requested ?? (managed || !session.account ? "org" : "personal");
  const view: BankView = search.view === "review" && managed ? "review" : preferred;
  const visibleView = view === "personal" && !session.account ? "org" : view;
  if (managed) {
    const filters: Record<string, string> = {};
    if (typeof search.subject === "string" && search.subject) filters.subject = search.subject;
    if (typeof search.grade === "string" && search.grade) filters.grade = search.grade;
    if (visibleView !== "org" && typeof search.page === "string" && search.page) filters.page = search.page;
    redirect(bankHref(visibleView, true, filters));
  }
  return <SharedQuestionViews session={session} search={search} view={visibleView} />;
}
