"use client";

import { useEffect, useRef } from "react";
import type { BookletDocumentId } from "../booklet-print";

export default function BookletPrintButton({ label, documentId }: { label: string; documentId?: BookletDocumentId }) {
  const cleanup = useRef<() => void>(undefined);
  useEffect(() => () => cleanup.current?.(), []);

  function print() {
    cleanup.current?.();
    const root = document.documentElement;
    if (!documentId) {
      delete root.dataset.bookletPrint;
      window.print();
      return;
    }

    function clearPrintSelection() {
      delete root.dataset.bookletPrint;
      window.removeEventListener("afterprint", clearPrintSelection);
      cleanup.current = undefined;
    }
    root.dataset.bookletPrint = documentId;
    cleanup.current = clearPrintSelection;
    window.addEventListener("afterprint", clearPrintSelection, { once: true });
    try {
      window.print();
    } catch (error) {
      clearPrintSelection();
      throw error;
    }
  }

  return <button type="button" className={documentId ? "btn-secondary" : "btn-primary"} onClick={print}>{label}</button>;
}
