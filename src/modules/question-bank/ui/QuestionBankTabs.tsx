import Link from "next/link";

export const MANAGED_BANK = "/kurum/soru-havuzu";
export const SHARED_BANK = "/sorular";
export const BANK_TABS = [
  { key: "kurum", label: "Kurum havuzu" },
  { key: "kisisel", label: "Sorularım" },
  { key: "genel", label: "Genel havuz" },
] as const;
export type BankView = (typeof BANK_TABS)[number]["key"] | "inceleme";
export type BankSearch = { gorunum?: string; ders?: string; seviye?: string; sayfa?: string };

export function bankHref(view: BankView, managed: boolean, search: Record<string, string> = {}) {
  const base = managed ? MANAGED_BANK : SHARED_BANK;
  const params = new URLSearchParams(managed && view === "kurum" ? search : { gorunum: view, ...search });
  return params.size ? `${base}?${params}` : base;
}

export default function QuestionBankTabs({ active, managed, personal, pending = 0, switcher }: {
  active: BankView; managed: boolean; personal: boolean; pending?: number; switcher?: React.ReactNode;
}) {
  const tabs = managed || !personal ? BANK_TABS : [BANK_TABS[1], BANK_TABS[0], BANK_TABS[2]];
  return (
    <div className="no-print mb-4 flex flex-wrap items-center justify-between gap-x-4 gap-y-2 border-b border-rule">
      <nav aria-label="Soru havuzu görünümleri" className="flex flex-wrap gap-x-2">
        {tabs.filter((tab) => personal || tab.key !== "kisisel").map(({ key, label }) => (
          <Link key={key} href={bankHref(key, managed)} aria-current={active === key ? "page" : undefined}
            className={`border-b-2 px-2.5 py-2 text-sm ${active === key ? "border-ink font-semibold text-ink" : "border-transparent text-lead hover:text-graphite"}`}>
            {label}
          </Link>
        ))}
      </nav>
      {managed && (
        <Link href={bankHref("inceleme", true)} aria-current={active === "inceleme" ? "page" : undefined}
          className={`rounded-md px-2.5 py-2 text-sm font-medium ${active === "inceleme" ? "bg-ink-soft text-ink" : "text-lead hover:bg-mist hover:text-graphite"}`}>
          Paylaşım istekleri{pending > 0 ? <span className="ml-1.5 font-semibold tabular-nums">{pending}</span> : null}
        </Link>
      )}
      {switcher}
    </div>
  );
}
