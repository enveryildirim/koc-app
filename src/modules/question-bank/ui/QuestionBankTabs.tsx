import Link from "next/link";
import { LinkPending } from "@/shared/ui/LinkPending";

export const MANAGED_BANK = "/kurum/soru-havuzu";
export const SHARED_BANK = "/sorular";
export const BANK_TABS = [
  { key: "org", label: "Kurum havuzu" },
  { key: "personal", label: "Sorularım" },
  { key: "general", label: "Genel havuz" },
] as const;
export type BankView = (typeof BANK_TABS)[number]["key"] | "review";
export type BankSearch = { view?: string; subject?: string; grade?: string; page?: string };

export function bankHref(view: BankView, managed: boolean, search: Record<string, string> = {}) {
  const base = managed ? MANAGED_BANK : SHARED_BANK;
  const params = new URLSearchParams(managed && view === "org" ? search : { view, ...search });
  return params.size ? `${base}?${params}` : base;
}

export default function QuestionBankTabs({ active, managed, personal, pending = 0, switcher }: {
  active: BankView; managed: boolean; personal: boolean; pending?: number; switcher?: React.ReactNode;
}) {
  const tabs = managed || !personal ? BANK_TABS : [BANK_TABS[1], BANK_TABS[0], BANK_TABS[2]];
  return (
    <div className="no-print mb-4 flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
      <nav aria-label="Soru havuzu görünümleri" className="flex flex-wrap gap-1">
        {tabs.filter((tab) => personal || tab.key !== "personal").map(({ key, label }) => (
          <Link key={key} href={bankHref(key, managed)} aria-current={active === key ? "page" : undefined}
            className="tab">
            {label}
            <LinkPending />
          </Link>
        ))}
      </nav>
      {managed && (
        <Link href={bankHref("review", true)} aria-current={active === "review" ? "page" : undefined}
          className="tab">
          Paylaşım istekleri{pending > 0 ? <span className="ml-1.5 font-semibold tabular-nums">{pending}</span> : null}
          <LinkPending />
        </Link>
      )}
      {switcher}
    </div>
  );
}
