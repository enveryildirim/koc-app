"use client";

import { useEffect, useRef } from "react";

/**
 * Kaydedilmemiş iş varken sayfadan çıkmadan önce sorar:
 * - sekmeyi kapatma ve yenileme (tarayıcının kendi uyarısı; iOS Safari göstermez),
 * - sayfadaki bağlantılar (Next.js geçişinde sayfa kapanmadığı için tarayıcı uyarısı çalışmaz),
 * - geri tuşu: geçmişe aynı adresle bir koruma adımı eklenir; geri basılınca önce soru çıkar.
 */
export function useLeaveWarning(active: boolean, message: string) {
  const live = useRef({ active, message });
  const guarded = useRef(false);
  const guardedHref = useRef("");
  const leaving = useRef(false);

  useEffect(() => {
    live.current = { active, message };
  }, [active, message]);

  useEffect(() => {
    if (!active) return;
    if (!guarded.current) {
      window.history.pushState(window.history.state, "", window.location.href);
      guarded.current = true;
      guardedHref.current = window.location.href;
    }
    const unload = (event: BeforeUnloadEvent) => {
      if (!leaving.current) event.preventDefault();
    };
    const click = (event: MouseEvent) => {
      if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      const link = event.target instanceof Element ? event.target.closest("a[href]") : null;
      if (!(link instanceof HTMLAnchorElement) || (link.target && link.target !== "_self") || link.hasAttribute("download")) return;
      if (link.origin !== window.location.origin) return; // başka siteye geçişte tarayıcı sorar
      if (link.pathname === window.location.pathname && link.search === window.location.search) return;
      if (window.confirm(live.current.message)) return;
      event.preventDefault();
      event.stopPropagation();
    };
    window.addEventListener("beforeunload", unload);
    window.addEventListener("click", click, true);
    return () => {
      window.removeEventListener("beforeunload", unload);
      window.removeEventListener("click", click, true);
    };
  }, [active]);

  useEffect(() => {
    const back = () => {
      // Sayfa içi bağlantı (#bölüm) da popstate üretir; adres değiştiyse geri gidilmemiştir.
      if (!guarded.current || window.location.href !== guardedHref.current) return;
      guarded.current = false;
      if (live.current.active && !window.confirm(live.current.message)) {
        window.history.pushState(window.history.state, "", window.location.href);
        guarded.current = true;
        return;
      }
      leaving.current = true; // geri gidiş sayfayı kapatırsa tarayıcı ikinci kez sormasın
      window.history.back(); // koruma adımı geçildi; asıl geri gidişi tamamla
    };
    window.addEventListener("popstate", back);
    return () => window.removeEventListener("popstate", back);
  }, []);
}
