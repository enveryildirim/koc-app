"use client";
import { addDays } from "@/shared/date";
import { useRouter } from "next/navigation";
import { startNavProgress } from "@/shared/ui/NavProgress";

/** Tarih seçici: önceki/sonraki gün, bugün ve takvim girişi. */
export default function DateNav({ date, today, base }: { date: string; today: string; base: string }) {
  const router = useRouter();
  const go = (d: string) => {
    startNavProgress();
    router.push(`${base}?date=${d}`);
  };
  const shift = (n: number) => go(addDays(date, n));
  return (
    <div className="flex flex-wrap items-center gap-2">
      <button className="btn-secondary px-3" onClick={() => shift(-1)} aria-label="Önceki gün">←</button>
      <input type="date" className="input w-auto" value={date} onChange={(e) => e.target.value && go(e.target.value)} />
      <button className="btn-secondary px-3" onClick={() => shift(1)} aria-label="Sonraki gün">→</button>
      {date !== today && <button className="btn text-brand-600 hover:bg-brand-50" onClick={() => go(today)}>Bugün</button>}
    </div>
  );
}
