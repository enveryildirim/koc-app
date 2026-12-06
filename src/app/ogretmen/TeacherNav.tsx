"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";

const ITEMS = [
  { href: "/ogretmen", label: "Bugün", match: (p: string) => p === "/ogretmen" || p.startsWith("/ogretmen/ders") || p.startsWith("/ogretmen/odev") },
  { href: "/ogretmen/degerlendirme", label: "Sözlü ve yazılı", match: (p: string) => p.startsWith("/ogretmen/degerlendirme") },
  { href: "/sorular?gorunum=kurum", label: "Soru havuzu", match: (p: string) => p.startsWith("/sorular") },
];

/** Öğretmen menüsü: kurum panelindeki sekmeyle aynı görünüm; aktif sayfa koyu dolgulu ve aria-current taşır. */
export default function TeacherNav() {
  const path = usePathname();
  return (
    <nav aria-label="Öğretmen menüsü" className="mx-auto flex max-w-2xl gap-1 px-3 pt-3 sm:px-4">
      {ITEMS.map((it) => {
        const active = it.match(path);
        return (
          <Link
            key={it.href}
            href={it.href}
            aria-current={active ? "page" : undefined}
            className={`flex min-h-11 flex-1 items-center justify-center rounded-md px-2 text-center text-[14px] ${
              active ? "bg-graphite font-semibold text-surface" : "text-lead ring-1 ring-rule ring-inset hover:text-graphite"
            }`}
          >
            {it.label}
          </Link>
        );
      })}
    </nav>
  );
}
