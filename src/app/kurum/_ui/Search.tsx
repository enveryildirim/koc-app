"use client";
import { usePathname, useRouter } from "next/navigation";
import { MCP_SETTINGS_PATH } from "@/shared/mcp";
import { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { MANAGER_ONLY, type NavGroup } from "@/shared/ui/OrgNav";
import { startNavProgress } from "@/shared/ui/NavProgress";
import { send } from "@/shared/ui/request";

/**
 * Hızlı arama (⌘K / Ctrl+K): öğrenci, sınıf, ders, öğretmen ve menü sayfaları. Dizin ilk açılışta bir kez çekilir,
 * arama istemcide yapılır. Türkçe harfler eşlenir ("ozturk" → Öztürk) ve her kelime ayrı aranır ("ela 9-b").
 */
type Index = {
  students: { id: string; name: string; no: string; cls: string }[];
  classes: { id: string; name: string; level: string }[];
  courses: { id: string; name: string; classroomId: string; cls: string; teacher: string }[];
  teachers: { id: string; name: string; branch: string }[];
};
type Hit = { key: string; label: string; sub: string; href: string; group: string };

const FOLD: Record<string, string> = { ç: "c", ğ: "g", ı: "i", ö: "o", ş: "s", ü: "u", â: "a", î: "i", û: "u" };
/** Türkçe küçük harf + harf eşleme: "ŞİMŞEK" ve "simsek" aynı. */
export const fold = (s: string) => s.toLocaleLowerCase("tr-TR").replace(/[çğıöşüâîû]/g, (c) => FOLD[c]);

/** Menüdeki sayfalar ve menüde ayrı maddesi olmayan alt sayfalar (üst maddesi menüdeyse). Menü birimin türüne göre gelir. */
const SUBPAGES: [href: string, label: string, section: string, parent: string][] = [
  ["/kurum/denemeler/yeni", "Yeni deneme", "Sınavlar", "/kurum/denemeler"],
  ["/kurum/puan-cetvelleri", "Puan cetvelleri", "Sözlü ve yazılı", "/kurum/degerlendirme"],
  ["/kurum/raporlar", "Devamsızlık raporları", "Raporlar", "/kurum/analiz"],
  ["/kurum/veli-bulteni", "Haftalık veli raporu", "Veli raporları", "/kurum/veli-karnesi"],
];
function pagesOf(nav: NavGroup[]): Hit[] {
  const pages: Hit[] = nav.flatMap((g, i) => g.links.map(([href, label]) => ({ key: `p${href}`, label, sub: i === 0 ? "Sayfa" : `Sayfa · ${g.title}`, href, group: "Sayfalar" })));
  for (const [href, label, section, parent] of SUBPAGES) {
    if (pages.some((p) => p.href === parent) && !pages.some((p) => p.href === href)) pages.push({ key: `p${href}`, label, sub: `Sayfa · ${section}`, href, group: "Sayfalar" });
  }
  return pages;
}

const PAGE_KEYWORDS: Record<string, string> = {
  "/kurum": "bugün ana sayfa",
  "/kurum/degerlendirme": "değerlendirme uygulama",
  "/kurum/denemeler": "optik okuma sınav",
  [MCP_SETTINGS_PATH]: "mcp ai agent claude claude code codex chatgpt antigravity gemini",
  "/kurum/analiz": "analiz",
  "/kurum/raporlar": "devam raporları",
  "/kurum/veli-karnesi": "veli karnesi",
};

function search(pages: Hit[], index: Index | null, q: string, manager: boolean): Hit[] {
  const words = fold(q).split(/\s+/).filter(Boolean);
  if (!words.length) return [];
  const match = (text: string) => {
    const t = fold(text);
    return words.every((w) => t.includes(w));
  };
  const out: Hit[] = [];
  if (index) {
    out.push(
      ...index.students
        .filter((s) => match(`${s.name} ${s.no} ${s.cls}`))
        .slice(0, 8)
        .map((s) => ({ key: `s${s.id}`, label: s.name, sub: [s.no, s.cls].filter(Boolean).join(" · "), href: `/kurum/ogrenciler/${s.id}`, group: "Öğrenciler" })),
      ...index.classes
        .filter((c) => match(`${c.name} ${c.level}`))
        .slice(0, 4)
        .map((c) => ({ key: `c${c.id}`, label: c.name, sub: "Sınıf", href: `/kurum/siniflar/${c.id}`, group: "Sınıflar" })),
      ...index.courses
        .filter((c) => match(`${c.name} ${c.cls}`))
        .slice(0, 5)
        .map((c) => ({ key: `d${c.id}`, label: `${c.cls} · ${c.name}`, sub: c.teacher, href: `/kurum/dersler?class=${c.classroomId}&course=${c.id}`, group: "Dersler" })),
      ...index.teachers
        .filter((t) => match(`${t.name} ${t.branch}`))
        .slice(0, 4)
        .map((t) => ({ key: `t${t.id}`, label: t.name, sub: t.branch, href: `/kurum/ders-programi/ogretmen/${t.id}`, group: "Personel" })),
    );
  }
  out.push(...pages.filter((p) => (manager || !MANAGER_ONLY.has(p.href)) && match(`${p.label} ${PAGE_KEYWORDS[p.href] ?? ""}`)).slice(0, 4));
  return out;
}

export default function Search({ nav, compact = false, manager = true }: { nav: NavGroup[]; compact?: boolean; manager?: boolean }) {
  const router = useRouter();
  const path = usePathname();
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState("");
  const [index, setIndex] = useState<Index | null>(null);
  const [error, setError] = useState("");
  const [sel, setSel] = useState(0);
  const input = useRef<HTMLInputElement>(null);

  useEffect(() => setOpen(false), [path]);
  // ⌘K / Ctrl+K her sayfada açar. Telefon ve masaüstü örneği aynı anda var: yalnızca masaüstündeki dinler.
  useEffect(() => {
    if (compact) return;
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setOpen((o) => !o);
      }
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [compact]);
  useEffect(() => {
    if (!open) return;
    setQ("");
    setSel(0);
    setTimeout(() => input.current?.focus(), 0);
    if (!index)
      void send<Index>("/api/org/search", "GET").then((r) => (r.ok ? setIndex(r.data) : setError("Arama dizini yüklenemedi.")));
  }, [open, index]);

  const pages = useMemo(() => pagesOf(nav), [nav]);
  const hits = useMemo(() => search(pages, index, q, manager), [pages, index, q, manager]);
  useEffect(() => setSel(0), [q]);

  function go(h: Hit | undefined) {
    if (!h) return;
    setOpen(false);
    if (h.href !== `${location.pathname}${location.search}`) startNavProgress();
    router.push(h.href);
  }
  function onKey(e: React.KeyboardEvent) {
    if (e.key === "Escape") setOpen(false);
    else if (e.key === "ArrowDown") {
      e.preventDefault();
      setSel((s) => Math.min(s + 1, hits.length - 1));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setSel((s) => Math.max(s - 1, 0));
    } else if (e.key === "Enter") go(hits[sel]);
  }

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-haspopup="dialog"
        aria-label="Ara"
        className={
          compact
            ? "inline-flex size-10 items-center justify-center rounded-md text-graphite hover:bg-surface"
            : "flex h-[32px] w-full items-center gap-2.5 rounded-md bg-surface px-2 text-left text-[14px] text-lead ring-1 ring-rule hover:ring-graphite/40 hover:text-graphite group-data-[collapsed=true]/sidebar:size-9 group-data-[collapsed=true]/sidebar:justify-center group-data-[collapsed=true]/sidebar:p-0"
        }
      >
        <svg width="17" height="17" viewBox="0 0 20 20" aria-hidden="true" className="shrink-0">
          <circle cx="8.5" cy="8.5" r="5.5" fill="none" stroke="currentColor" strokeWidth="1.7" />
          <path d="m13 13 4 4" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" />
        </svg>
        {!compact && <><span className="flex-1 group-data-[collapsed=true]/sidebar:hidden">Ara…</span><kbd className="text-[11px] text-lead group-data-[collapsed=true]/sidebar:hidden">⌘K</kbd></>}
      </button>
      {open &&
        createPortal(
          <div className="fixed inset-0 z-50 flex items-start justify-center px-3 pt-[8vh]" role="dialog" aria-modal="true" aria-label="Ara">
            <button type="button" aria-label="Kapat" onClick={() => setOpen(false)} className="absolute inset-0 bg-graphite/30" />
            <div className="relative w-full max-w-lg overflow-hidden rounded-xl bg-surface ring-1 ring-rule">
              <input
                ref={input}
                value={q}
                onChange={(e) => setQ(e.target.value)}
                onKeyDown={onKey}
                placeholder="Öğrenci adı ya da numarası, sınıf, ders, öğretmen, sayfa…"
                className="w-full border-b border-rule bg-transparent px-4 py-3 text-[15px] outline-none"
                role="combobox"
                aria-expanded={hits.length > 0}
                aria-controls="arama-sonuclari"
                aria-activedescendant={hits[sel] ? `arama-${hits[sel].key}` : undefined}
              />
              <ul id="arama-sonuclari" role="listbox" className="max-h-[60vh] overflow-y-auto py-1">
                {hits.map((h, i) => (
                  <li key={h.key} role="option" id={`arama-${h.key}`} aria-selected={i === sel}>
                    {(i === 0 || hits[i - 1].group !== h.group) && <div className="px-4 pt-2 pb-1 text-[11.5px] text-lead">{h.group}</div>}
                    <button
                      type="button"
                      onMouseEnter={() => setSel(i)}
                      onClick={() => go(h)}
                      className={`flex w-full items-baseline gap-2 px-4 py-2 text-left ${i === sel ? "bg-paper" : ""}`}
                    >
                      <span className="font-medium">{h.label}</span>
                      <span className="truncate text-[13px] text-lead">{h.sub}</span>
                    </button>
                  </li>
                ))}
                {q.trim() && !hits.length && <li className="px-4 py-3 text-sm text-lead">{index ? "Sonuç yok." : error || "Yükleniyor…"}</li>}
                {q.trim() && hits.length > 0 && !index && <li className="px-4 py-2 text-[13px] text-lead">{error || "Öğrenci ve sınıflar yükleniyor…"}</li>}
                {!q.trim() && <li className="px-4 py-3 text-[13px] text-lead">Ör. “ozturk”, “2046”, “9-b”, “yoklama”. ↑ ↓ ile seçin, Enter ile açın.</li>}
              </ul>
            </div>
          </div>,
          document.body,
        )}
    </>
  );
}
