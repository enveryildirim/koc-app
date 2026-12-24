"use client";

import { createContext, useContext, useState, type ReactNode } from "react";
import PrintButton from "./PrintButton";

type Student = { id: string; name: string };
type Selection = { students: Student[]; excluded: ReadonlySet<string>; setExcluded: (next: ReadonlySet<string>) => void };

const SelectionContext = createContext<Selection | null>(null);

function useSelection() {
  const value = useContext(SelectionContext);
  if (!value) throw new Error("PrintSelection dışında kullanıldı");
  return value;
}

/**
 * Toplu basımda öğrenci seçimi: işareti kaldırılan (ör. sınava gelmeyen) öğrenci önizlemeden ve baskıdan çıkar.
 * Seçim kaydedilmez; sayfa sınıfa göre `key` verir, sınıf değişince herkes yeniden seçili olur.
 */
export function PrintSelection({ students, children }: { students: Student[]; children: ReactNode }) {
  const [excluded, setExcluded] = useState<ReadonlySet<string>>(new Set());
  return <SelectionContext.Provider value={{ students, excluded, setExcluded }}>{children}</SelectionContext.Provider>;
}

export function PrintSelectionList() {
  const { students, excluded, setExcluded } = useSelection();
  const selected = students.filter((s) => !excluded.has(s.id)).length;

  function toggle(id: string) {
    const next = new Set(excluded);
    if (!next.delete(id)) next.add(id);
    setExcluded(next);
  }

  return (
    <fieldset className="no-print min-w-0 text-xs">
      <legend className="sr-only">Basılacak öğrenciler</legend>
      <div className="mb-1.5 flex flex-wrap items-center gap-x-3 gap-y-1">
        <span className="text-lead" aria-live="polite">
          <span className="font-medium">Basılacak öğrenciler:</span> {selected} / {students.length}
        </span>
        <button
          type="button"
          className="text-brand-700 hover:underline"
          onClick={() => setExcluded(selected === students.length ? new Set(students.map((s) => s.id)) : new Set())}
        >
          {selected === students.length ? "Tümünü kaldır" : "Tümünü seç"}
        </button>
      </div>
      <div className="flex max-h-40 flex-wrap gap-x-4 gap-y-1.5 overflow-y-auto">
        {students.map((s) => (
          <label key={s.id} className={`flex items-center gap-1.5 ${excluded.has(s.id) ? "text-lead line-through" : ""}`}>
            <input type="checkbox" checked={!excluded.has(s.id)} onChange={() => toggle(s.id)} />
            {s.name}
          </label>
        ))}
      </div>
    </fieldset>
  );
}

/** `label` sayının ardından gelir: "2 öğrenciyi yazdır". `severalUnits`: tek öğrencinin de birden çok belgesi var. */
export function PrintSelectedButton({ prefix = "", label, severalUnits = false }: { prefix?: string; label: string; severalUnits?: boolean }) {
  const { students, excluded } = useSelection();
  const selected = students.filter((s) => !excluded.has(s.id)).length;
  return <PrintButton label={`${prefix}${selected} ${label}`} duplex={selected > 1 || severalUnits} disabled={selected === 0} />;
}

/** Bir öğrencinin basılacak sayfaları. Seçili değilse gizlenir; arkalı önlü hizalama da onu saymaz. */
export function PrintItem({ id, className = "", children }: { id: string; className?: string; children: ReactNode }) {
  const off = useSelection().excluded.has(id);
  return <section data-print-item={off ? "off" : "on"} className={off ? "hidden" : className}>{children}</section>;
}
