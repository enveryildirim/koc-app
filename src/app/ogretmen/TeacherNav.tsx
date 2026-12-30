"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { LinkPending } from "@/shared/ui/LinkPending";

const ITEMS: { href: string; label: string; match: (p: string) => boolean; memorization?: boolean; termComments?: boolean }[] = [
  { href: "/ogretmen", label: "Bugün", match: (p: string) => p === "/ogretmen" || p.startsWith("/ogretmen/ders") || p.startsWith("/ogretmen/odev") },
  { href: "/ogretmen/degerlendirme", label: "Sözlü ve yazılı", match: (p: string) => p.startsWith("/ogretmen/degerlendirme") },
  { href: "/ogretmen/ezber", label: "Ezber", match: (p: string) => p.startsWith("/ogretmen/ezber"), memorization: true },
  { href: "/ogretmen/kanaat", label: "Kanaat", match: (p: string) => p.startsWith("/ogretmen/kanaat"), termComments: true },
];

/** Öğretmen menüsü: kurum panelindeki sekmeyle aynı görünüm; aktif sayfa koyu dolgulu ve aria-current taşır. */
export default function TeacherNav({ memorization = false, termComments = false }: { memorization?: boolean; termComments?: boolean }) {
  const path = usePathname();
  return (
    <nav aria-label="Öğretmen menüsü" className="mx-auto flex max-w-2xl gap-1 px-3 pt-3 sm:px-4">
      {ITEMS.filter((it) => (!it.memorization || memorization) && (!it.termComments || termComments)).map((it) => {
        const active = it.match(path);
        return (
          <Link
            key={it.href}
            href={it.href}
            aria-current={active ? "page" : undefined}
            className={`nav-link flex min-h-11 flex-1 items-center justify-center rounded-md px-2 text-center text-[14px] ${
              active ? "bg-graphite font-semibold text-surface" : "text-lead ring-1 ring-rule ring-inset hover:text-graphite"
            }`}
          >
            {it.label}
            <LinkPending />
          </Link>
        );
      })}
    </nav>
  );
}
