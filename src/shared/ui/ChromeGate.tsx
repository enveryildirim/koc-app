"use client";

import { usePathname } from "next/navigation";

/**
 * Site menüsü ve alt bilgi yalnız menülü sayfalarda gösterilir. Veli ve çözüm sayfaları kurum markasıyla,
 * kurum paneli ve öğretmen ekranı kendi çerçeveleriyle açılır.
 * Karar istemcide verilir: kök düzen sayfa içi geçişlerde yeniden çizilmez; sunucuda verilen karar eski sayfada kalır
 * (öğretmen soru havuzundan "Bugün"e dönünce site menüsü ekranda kalıyordu).
 */
export function isBarePath(path: string) {
  return path.startsWith("/veli/") || path.startsWith("/cozum/") || path === "/kurum" || path.startsWith("/kurum/") || path === "/ogretmen" || path.startsWith("/ogretmen/");
}

export default function ChromeGate({ children }: { children: React.ReactNode }) {
  return isBarePath(usePathname() ?? "") ? null : <>{children}</>;
}
