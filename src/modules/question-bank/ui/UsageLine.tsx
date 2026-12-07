import { DIFFICULTY, type BankUsage } from "../index";
import { fmtDay, lower, type GridItem } from "./gridShared";

/** Kart üzerindeki tek satırlık kullanım özeti; tıklanınca ayrıntı açılır. */
export default function UsageLine({ q, u, onOpen }: { q: GridItem; u?: BankUsage; onOpen: () => void }) {
  // Kullanılmamış soru varsayılan durum: ayrı satır açılmaz ("Ayrıntı" alt satırda); "Hiç kullanılmadı" süzgeçte seçilir
  if (!u) return null;
  const parts = [
    u.exams ? `${u.exams} sınav` : "",
    u.worksheets ? `${u.worksheets} çalışma kağıdı` : "",
    u.last ? `son ${fmtDay(u.last)}` : "",
    u.p !== null ? `%${u.p} doğru (${u.n} öğr.)` : "",
  ].filter(Boolean);
  const off = u.measured && u.measured !== q.difficulty ? u.measured : null;
  return (
    <button type="button" onClick={onOpen} className="block w-full border-t border-rule px-2.5 py-1 text-left text-xs text-lead hover:bg-mist/60" title="Kullanım geçmişini aç">
      <span className="flex justify-between gap-2">
        <span className="truncate">{parts.join(" · ")}</span>
        <span className="shrink-0 font-semibold text-graphite">Ayrıntı</span>
      </span>
      {(u.flag || off || u.classIds.length > 0) && (
        <span className="flex min-w-0 gap-2">
          {u.flag && <span className="shrink-0 font-semibold text-red-700">{u.flag}</span>}
          {!u.flag && off && <span className="shrink-0 text-amber-700">ölçülen: {lower(DIFFICULTY[off])}</span>}
          {u.classIds.length > 0 && <span className="truncate">Gören: {[...new Set(u.uses.flatMap((x) => x.classes))].sort((a, b) => a.localeCompare(b, "tr")).join(", ")}</span>}
        </span>
      )}
    </button>
  );
}
