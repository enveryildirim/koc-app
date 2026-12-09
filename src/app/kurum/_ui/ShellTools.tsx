import HelpButton from "@/shared/ui/HelpButton";
import Search from "./Search";

/**
 * Kenar çubuğunun üstü: arama (⌘K) ve sayfa yardımı (?). Hızlı "+ Ekle" düğmesi kaldırıldı (sınıf / öğretmen / ders
 * nadiren eklenir; Yönetim sayfalarında formları var). Geri gerekirse: commit 2dc619c, QuickAdd.tsx.
 */
export function SidebarTools({ manager }: { manager: boolean }) {
  return (
    <div className="flex flex-col gap-1.5 group-data-[collapsed=true]/sidebar:items-center">
      <Search manager={manager} />
      <HelpButton variant="sidebar" shortcut />
    </div>
  );
}

/** Telefon üst çubuğu: arama ve yardım simgeleri. */
export function BarTools({ manager }: { manager: boolean }) {
  return (
    <span className="flex items-center">
      <Search compact manager={manager} />
      <HelpButton variant="icon" />
    </span>
  );
}
