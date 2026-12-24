"use client";
import DuplexOption from "./DuplexOption";

/** `duplex`: birden çok öğrenci ya da form basan ekranlarda "Arkalı önlü" seçimini de gösterir. */
export default function PrintButton({ label = "Yazdır", duplex = false, disabled = false }: { label?: string; duplex?: boolean; disabled?: boolean }) {
  return (
    <>
      {duplex && <DuplexOption />}
      <button className="btn-secondary" disabled={disabled} onClick={() => window.print()}>{label}</button>
    </>
  );
}
