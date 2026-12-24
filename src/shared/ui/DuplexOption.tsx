"use client";

import { useEffect, useState } from "react";
import { insertDuplexBlanks } from "@/shared/print/duplex";

const KEY = "print:duplex";

/**
 * "Arkalı önlü" seçimi. Açıkken `data-print-unit` işaretli her birim yeni kâğıttan başlar (bkz. shared/print/duplex).
 * Tarayıcı yazıcının arkalı önlü basıp basmadığını bildirmediği için seçim kullanıcıdadır; tarayıcıda hatırlanır.
 * Varsayılan açıktır: gereksiz boş sayfa kâğıdı ziyan etmez, eksik boş sayfa ise bütün baskıyı bozar.
 */
export default function DuplexOption() {
  const [on, setOn] = useState(true);
  useEffect(() => {
    try {
      setOn(localStorage.getItem(KEY) !== "0");
    } catch { /* depolama kapalıysa varsayılan kalır */ }
  }, []);

  useEffect(() => {
    if (!on) return;
    let remove: (() => void) | undefined;
    const clear = () => { remove?.(); remove = undefined; };
    const insert = () => { clear(); remove = insertDuplexBlanks(); };
    window.addEventListener("beforeprint", insert);
    window.addEventListener("afterprint", clear);
    return () => {
      window.removeEventListener("beforeprint", insert);
      window.removeEventListener("afterprint", clear);
      clear();
    };
  }, [on]);

  function change(next: boolean) {
    setOn(next);
    try {
      localStorage.setItem(KEY, next ? "1" : "0");
    } catch { /* seçim yalnızca bu sayfada geçerli olur */ }
  }

  return (
    <label className="no-print flex items-center gap-1.5 text-sm" title="Her öğrenci ve her form yeni kâğıttan başlar; tek sayfada bitenin arkası boş kalır. Tek yüze basıyorsanız kapatın.">
      <input type="checkbox" checked={on} onChange={(e) => change(e.target.checked)} />
      Arkalı önlü
    </label>
  );
}
