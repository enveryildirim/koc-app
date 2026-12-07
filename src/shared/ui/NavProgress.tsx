"use client";

/**
 * Sayfa geçişinde ekranın üstünde ince ilerleme çubuğu. Sunucu yeni sayfayı hazırlarken eski sayfa ekranda kaldığı için tıklamanın
 * algılandığını gösterir. Başlatan: site içi bağlantı tıklaması ve GET süzgeç formları (aynı sayfada yalnızca adres parametresi
 * değişse de). Biten: adres (yol ya da parametre) değişince; tam sayfa yüklemesinde sayfa zaten yenilenir. Hızlı geçişlerde
 * görünmez (kısa gecikme), takılırsa 20 sn sonra kendiliğinden kapanır. Kök yerleşimde bir kez kullanılır (Suspense içinde).
 * Geçiş sürerken kökte `data-navigating` işareti durur; 300 ms'yi aşan geçişte içerik bununla hafifçe solar (globals.css .nav-dim).
 */
import { useEffect, useRef, useState } from "react";
import { usePathname, useSearchParams } from "next/navigation";

const SHOW_AFTER = 120;
const START_EVENT = "nav-progress:start";

/** Koddan yapılan geçişlerde (router.push) çubuğu başlatır; bağlantı ve form geçişleri kendiliğinden yakalanır. */
export const startNavProgress = () => window.dispatchEvent(new Event(START_EVENT));
const GIVE_UP = 20_000;

/** Tıklama site içinde başka bir adrese mi gidiyor (yeni sekme, indirme, dış site, yalnızca #çapa değil)? */
function internalTarget(e: MouseEvent) {
  if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return null;
  const a = (e.target as Element | null)?.closest?.("a[href]") as HTMLAnchorElement | null;
  if (!a || a.target && a.target !== "_self" || a.hasAttribute("download")) return null;
  const url = new URL(a.href, location.href);
  if (url.origin !== location.origin || url.pathname.startsWith("/api/")) return null;
  if (url.pathname === location.pathname && url.search === location.search) return null;
  return url;
}

export default function NavProgress() {
  const pathname = usePathname();
  const search = useSearchParams();
  const [width, setWidth] = useState(0);
  const [visible, setVisible] = useState(false);
  const timers = useRef<number[]>([]);
  const active = useRef(false);

  const clear = () => {
    timers.current.forEach((t) => clearTimeout(t));
    timers.current = [];
  };

  const done = () => {
    if (!active.current) return;
    active.current = false;
    delete document.documentElement.dataset.navigating;
    clear();
    setWidth(100);
    timers.current.push(window.setTimeout(() => setVisible(false), 200), window.setTimeout(() => setWidth(0), 450));
  };

  const start = () => {
    clear();
    active.current = true;
    // Geçiş uzarsa (300 ms) içerik hafifçe solar; bkz. globals.css .nav-dim
    document.documentElement.dataset.navigating = "";
    setWidth(0);
    timers.current.push(
      window.setTimeout(() => {
        if (!active.current) return;
        setVisible(true);
        setWidth(25);
        // Yavaşlayarak %90'a kadar ilerler; bitişi adres değişimi belirler
        let w = 25;
        const step = () => {
          if (!active.current) return;
          w += (90 - w) * 0.12;
          setWidth(w);
          timers.current.push(window.setTimeout(step, 300));
        };
        timers.current.push(window.setTimeout(step, 300));
      }, SHOW_AFTER),
      window.setTimeout(done, GIVE_UP),
    );
  };

  useEffect(() => {
    const onClick = (e: MouseEvent) => {
      if (internalTarget(e)) start();
    };
    const onSubmit = (e: SubmitEvent) => {
      const form = e.target as HTMLFormElement;
      // Bileşenin kendisi işlediği formlar (fetch ile kaydetme) preventDefault çağırır; onlarda düğme kendi durumunu gösterir
      if (e.defaultPrevented || (form.method || "get").toLowerCase() !== "get" || form.target === "_blank") return;
      start();
    };
    document.addEventListener("click", onClick);
    document.addEventListener("submit", onSubmit);
    window.addEventListener(START_EVENT, start);
    return () => {
      document.removeEventListener("click", onClick);
      document.removeEventListener("submit", onSubmit);
      window.removeEventListener(START_EVENT, start);
      clear();
    };
    // start / done yalnızca ref ve setState kullanır; dinleyiciler bir kez kurulur
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Adres değişti: yeni sayfa geldi
  useEffect(done, [pathname, search]);

  return (
    <div
      aria-hidden="true"
      className="no-print pointer-events-none fixed inset-x-0 top-0 z-[100] h-[3px]"
      style={{ opacity: visible ? 1 : 0, transition: "opacity 200ms" }}
    >
      <div className="h-full bg-brand-600 shadow-[0_0_6px_var(--color-brand-500)]" style={{ width: `${width}%`, transition: width ? "width 300ms ease-out" : "none" }} />
    </div>
  );
}
