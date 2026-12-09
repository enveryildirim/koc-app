"use client";
import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import Drawer from "@/shared/ui/Drawer";
import { send } from "@/shared/ui/request";
import { fmtDay } from "@/shared/date";

type ClassChoice = { id: string; name: string; subject: string };

const fmt = (d: string) => fmtDay(d, { day: "numeric", month: "long" });

/**
 * Müfredattan tek adımda yıllık plan: düzeyin planı olmayan sınıfları işaretli gelir, ilk hafta seçilir, her sınıfa
 * müfredattaki sırayla plan açılır (tatil haftaları sınıfın takvimine göre atlanır). Konu listesini değiştirmek
 * isteyen "Konuları düzenleyerek oluştur" ile plan editörüne gider.
 */
export default function PlanFromCurriculum({
  setName,
  topics,
  source,
  levelId,
  classes,
  year,
  range,
  defaultStart,
  thisWeek,
  editorHref,
}: {
  setName: string;
  topics: number;
  /** Müfredattan üretilen plan metni (`planSourceOf`) */
  source: string;
  levelId: string | null;
  classes: ClassChoice[];
  year: number;
  range: { from: string; to: string };
  defaultStart: string;
  /** Bu haftanın Pazartesi'si (yıl ortasında başlayan kurum için kısayol) */
  thisWeek: string;
  editorHref: string;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [picked, setPicked] = useState<string[]>(() => classes.map((c) => c.id));
  const [start, setStart] = useState(defaultStart);
  const [busy, setBusy] = useState(false);
  const [errors, setErrors] = useState<string[]>([]);
  const thisWeekInYear = thisWeek >= range.from && thisWeek <= range.to && thisWeek !== start;
  // Oluşturulan sınıflar yenilemede listeden düşer; seçim yalnız listedekilerden sayılır
  const chosen = classes.filter((c) => picked.includes(c.id));

  async function create() {
    setBusy(true);
    setErrors([]);
    const failed: string[] = [];
    for (const c of chosen) {
      const r = await send(`/api/org/plans`, "POST", { classroomId: c.id, subject: c.subject, year, startDate: start, source, curriculumLevelId: levelId });
      if (!r.ok) failed.push(`${c.name}: ${r.error}`);
    }
    setBusy(false);
    router.refresh();
    if (failed.length) setErrors(failed);
    else setOpen(false);
  }

  return (
    <>
      <button type="button" className="text-[13px] text-lead hover:text-graphite" onClick={() => setOpen(true)}>
        Yıllık plan oluştur ›
      </button>
      <Drawer
        open={open}
        title="Yıllık plan oluştur"
        onClose={() => setOpen(false)}
        footer={
          <>
            <button type="button" className="btn-secondary ml-auto" onClick={() => setOpen(false)}>Vazgeç</button>
            <button type="button" className="btn-primary" disabled={busy || !chosen.length || !start} onClick={create}>
              {busy ? "Oluşturuluyor…" : chosen.length > 1 ? `${chosen.length} plan oluştur` : "Planı oluştur"}
            </button>
          </>
        }
      >
        <p className="text-sm">
          <b>{setName}</b> müfredatındaki {topics} konu, sırası ve süresiyle haftalara dağıtılır; tatil haftaları atlanır.
          Planı sonra sınıf sınıf düzenleyebilirsiniz.
        </p>
        <fieldset className="mt-4">
          <legend className="label">Sınıflar</legend>
          <div className="space-y-1.5">
            {classes.map((c) => (
              <label key={c.id} className="flex items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  checked={picked.includes(c.id)}
                  onChange={(e) => setPicked(e.target.checked ? [...picked, c.id] : picked.filter((x) => x !== c.id))}
                />
                {c.name}
              </label>
            ))}
          </div>
        </fieldset>
        <label className="mt-4 block">
          <span className="label">İlk hafta</span>
          <input type="date" className="input" min={range.from} max={range.to} value={start} onChange={(e) => setStart(e.target.value)} />
        </label>
        {thisWeekInYear && (
          <p className="mt-1.5 text-[13px] text-lead">
            Yıl ortasında başlıyorsanız{" "}
            <button type="button" className="text-brand-700 underline underline-offset-2" onClick={() => setStart(thisWeek)}>
              bu haftayı ({fmt(thisWeek)}) seçin
            </button>
            ; yoksa geçmiş haftaların konuları gecikmiş görünür.
          </p>
        )}
        <p className="mt-6 border-t border-rule pt-3 text-[13px] text-lead">
          Sırayı veya süreleri önceden değiştirmek mi istiyorsunuz?{" "}
          <Link href={editorHref} className="text-brand-700 underline underline-offset-2">Konuları düzenleyerek oluşturun</Link>
        </p>
        {errors.length > 0 && (
          <ul className="mt-4 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">
            {errors.map((e) => <li key={e}>{e}</li>)}
          </ul>
        )}
      </Drawer>
    </>
  );
}
