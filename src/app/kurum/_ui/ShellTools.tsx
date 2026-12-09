import HelpButton from "@/shared/ui/HelpButton";
import Search from "./Search";

/**
 * Kenar çubuğunun üstü: arama (⌘K) ve sayfa yardımı (?). Hızlı "+ Ekle" düğmesi kaldırıldı (sınıf / öğretmen / ders
 * nadiren eklenir; Yönetim sayfalarında formları var). Geri gerekirse: commit 2dc619c, QuickAdd.tsx.
 */
export function SidebarTools() {
  return (
    <div className="flex flex-col gap-1.5 group-data-[collapsed=true]/sidebar:items-center">
      <Search />
      <HelpButton variant="sidebar" shortcut />
    </div>
  );
}

/** Telefon üst çubuğu: arama ve yardım simgeleri. */
export function BarTools() {
  return (
    <span className="flex items-center">
      <Search compact />
      <HelpButton variant="icon" />
    </span>
  );
}
