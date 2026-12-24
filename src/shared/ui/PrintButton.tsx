"use client";
import DuplexOption from "./DuplexOption";

/** `duplex`: birden çok öğrenci ya da form basan ekranlarda "Arkalı önlü" seçimini de gösterir. */
export default function PrintButton({ label = "Yazdır", duplex = false }: { label?: string; duplex?: boolean }) {
  return (
    <>
      {duplex && <DuplexOption />}
      <button className="btn-secondary" onClick={() => window.print()}>{label}</button>
    </>
  );
}
