import { READINESS_LABELS, type ReadinessStatus } from "@/modules/reporting";

/** Hazırlık durumlarının renkleri: yeşil hazır, sarı sınırda, kırmızı hazır değil, gri deneme yok. */
export const READINESS_TONES: Record<ReadinessStatus, string> = {
  ready: "bg-emerald-50 text-emerald-800 ring-emerald-200",
  borderline: "bg-amber-50 text-amber-800 ring-amber-200",
  notReady: "bg-red-50 text-red-800 ring-red-200",
  untested: "bg-mist text-lead ring-rule",
};

/** Puan değişimi oku: önceki denemeye göre artış ya da düşüş (fark 1 puandan azsa gösterilmez). */
function Trend({ score, previous }: { score: number | null; previous: number | null }) {
  if (score === null || previous === null || Math.abs(score - previous) < 1) return null;
  const up = score > previous;
  return <span className={up ? "text-emerald-700" : "text-red-700"} title={`Önceki deneme: ${previous}`} aria-label={up ? "yükseldi" : "düştü"}>{up ? "↑" : "↓"}</span>;
}

/** Öğrencinin bir dersi: ders adı, son deneme puanı ve durum rengi. */
export function ReadinessChip({ name, status, score, previous, exam }: {
  name: string; status: ReadinessStatus; score: number | null; previous: number | null; exam: string | null;
}) {
  const title = `${name}: ${READINESS_LABELS[status]}${exam ? ` · ${exam}` : ""}`;
  return (
    <span title={title} className={`inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-xs ring-1 ${READINESS_TONES[status]}`}>
      <span className="max-w-[11rem] truncate">{name}</span>
      {/* Ders adı çoğu zaman rakamla biter ("Matematik - 3"); puan ince çizgiyle ayrılır */}
      <b className="num border-l border-current/30 pl-1">{score === null ? "—" : Math.round(score)}</b>
      <Trend score={score} previous={previous} />
      <span className="sr-only">{READINESS_LABELS[status]}</span>
    </span>
  );
}
