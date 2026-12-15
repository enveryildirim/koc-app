import HelpButton from "@/shared/ui/HelpButton";
import type { NavGroup } from "@/shared/ui/OrgNav";
import Search from "./Search";

/**
 * Kenar çubuğunun üstü: arama (⌘K) ve sayfa yardımı (?). Hızlı "+ Ekle" düğmesi kaldırıldı (sınıf / öğretmen / ders
 * nadiren eklenir; Yönetim sayfalarında formları var). Geri gerekirse: commit 2dc619c, QuickAdd.tsx.
 */
export function SidebarTools({ nav, manager }: { nav: NavGroup[]; manager: boolean }) {
  return (
    <div className="flex flex-col gap-1.5 group-data-[collapsed=true]/sidebar:items-center">
      <Search nav={nav} manager={manager} />
      <HelpButton variant="sidebar" shortcut />
    </div>
  );
}

/** Telefon üst çubuğu: arama ve yardım simgeleri. */
export function BarTools({ nav, manager }: { nav: NavGroup[]; manager: boolean }) {
  return (
    <span className="flex items-center">
      <Search nav={nav} compact manager={manager} />
      <HelpButton variant="icon" />
    </span>
  );
}
