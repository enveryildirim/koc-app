"use client";

import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { useState } from "react";

/** Soru havuzu: bir sorunun kaynaktan kitapçığa yolu. Adımlar gerçekten sıralı, bu yüzden numaralı. */
const STEPS: [string, string][] = [
  ["Kaynaktan alın", "Kitap ya da deneme PDF'inde soruyu kırpın; şekli soruyla birlikte gelir. Yapay zekâ aracınız MCP bağlantısıyla bir kitaptaki soruları toplu aktarır ya da yeni soru yazar."],
  ["Konuya bağlanır", "Soru ders, konu ve kazanımla etiketlenir. Aynı soru havuza ikinci kez girmez."],
  ["Öğretmen onaylar", "Onaylanmayan soru hiçbir sınava girmez; yapay zekânın yazdığı da dahil."],
  ["Kitapçığa girer", "Onaylı sorulardan sınav, deneme ya da çalışma kâğıdı hazırlanır, optik formu birlikte basılır."],
];

function Question({ small }: { small?: boolean }) {
  return (
    <div className={small ? "text-[10px] leading-snug" : "text-[13px] leading-relaxed"}>
      <p>
        <b className="num mr-1">7.</b>(0,5)<sup>−2</sup> · 2,5 işleminin sonucu kaçtır?
      </p>
      <p className="num mt-1 grid grid-cols-4 gap-1">
        <span>A) 2,5</span>
        <span>B) 4</span>
        <span>C) 6,25</span>
        <span>D) 10</span>
      </p>
    </div>
  );
}

function Lines({ n, from = 0 }: { n: number; from?: number }) {
  return (
    <div className="space-y-1.5">
      {Array.from({ length: n }, (_, i) => (
        <span key={i} className="block h-1.5 rounded-full bg-black/10" style={{ width: `${[92, 78, 85, 64, 88, 70][(i + from) % 6]}%` }} />
      ))}
    </div>
  );
}

function Stage({ step, reduce }: { step: number; reduce: boolean | null }) {
  const pop = (delay = 0.15) => ({ initial: reduce ? false : ({ opacity: 0, y: 8 } as const), animate: { opacity: 1, y: 0 }, transition: { delay: reduce ? 0 : delay, duration: 0.3 } });
  if (step === 0)
    return (
      <div className="mx-auto w-full max-w-[19rem] rounded bg-white p-4 shadow-[0_1px_0_rgba(0,0,0,.08),0_10px_30px_-18px_rgba(0,0,0,.35)]">
        <p className="mb-3 text-[10px] text-[#5f656c]">deneme-kitabi.pdf, sayfa 14</p>
        <Lines n={3} />
        <div className="relative my-3 p-2">
          <Question small />
          <motion.span
            aria-hidden
            className="absolute inset-0 rounded-sm border-2 border-dashed border-[#a03d62]"
            initial={reduce ? false : { clipPath: "inset(0 100% 100% 0)" }}
            animate={{ clipPath: "inset(0 0% 0% 0)" }}
            transition={{ duration: 0.7, ease: "easeOut", delay: 0.2 }}
          />
        </div>
        <Lines n={4} from={2} />
        <motion.p {...pop(1.1)} className="mt-4 flex items-center gap-2 border-t border-black/10 pt-3 text-[11px]">
          <span className="rounded bg-[#262a2e] px-1.5 py-0.5 text-[10px] font-semibold text-white">MCP</span>
          Yapay zekâ aracınızdan 12 soru geldi, onay bekliyor.
        </motion.p>
      </div>
    );
  if (step === 1)
    return (
      <div className="mx-auto w-full max-w-[22rem] rounded-lg bg-white p-5 ring-1 ring-black/10">
        <Question />
        <div className="mt-4 flex flex-wrap gap-1.5 text-[12px]">
          {["Matematik, 8. sınıf", "Üslü ifadeler", "Kazanım M.8.1.2.1"].map((t, i) => (
            <motion.span key={t} {...pop(0.15 + i * 0.25)} className="rounded-full bg-[#eceee9] px-2.5 py-0.5">
              {t}
            </motion.span>
          ))}
        </div>
        <motion.p {...pop(1)} className="mt-3 text-[12px] text-[#5f656c]">
          Benzer soru yok, havuza eklendi.
        </motion.p>
      </div>
    );
  if (step === 2)
    return (
      <div className="relative mx-auto w-full max-w-[22rem] rounded-lg bg-white p-5 ring-1 ring-black/10">
        <Question />
        <p className="mt-4 text-[12px] text-[#5f656c]">Çözüm: (0,5)⁻² = 4, 4 · 2,5 = 10</p>
        <motion.span
          className="absolute -bottom-4 right-4 rotate-[-8deg] rounded-md border-2 border-[#a03d62] bg-white px-3 py-1 font-display text-lg font-semibold text-[#a03d62] [font-stretch:82%]"
          initial={reduce ? false : { scale: 2.2, opacity: 0, rotate: -20 }}
          animate={{ scale: 1, opacity: 1, rotate: -8 }}
          transition={{ type: "spring", stiffness: 420, damping: 18, delay: 0.25 }}
        >
          Onaylandı
        </motion.span>
      </div>
    );
  return (
    <div className="mx-auto grid w-full max-w-[24rem] grid-cols-2 gap-4 rounded bg-white p-4 shadow-[0_1px_0_rgba(0,0,0,.08),0_10px_30px_-18px_rgba(0,0,0,.35)]">
      <p className="col-span-2 flex justify-between border-b border-black/15 pb-1.5 text-[10px] font-semibold">
        <span>8. sınıf tarama sınavı</span>
        <span>A kitapçığı</span>
      </p>
      <div className="space-y-4">
        <Lines n={3} />
        <Lines n={4} from={3} />
      </div>
      <div className="space-y-4">
        <motion.div {...pop(0.2)} className="rounded-sm bg-[#f4e6eb]/60 p-1 ring-1 ring-[#a03d62]/40">
          <Question small />
        </motion.div>
        <Lines n={3} from={1} />
      </div>
    </div>
  );
}

export default function BankBand() {
  const [step, setStep] = useState(0);
  const reduce = useReducedMotion();
  return (
    <div className="grid items-center gap-10 md:grid-cols-[minmax(0,1fr)_minmax(0,26rem)] lg:gap-16">
      <ol className="divide-y divide-rule border-y border-rule">
        {STEPS.map(([title, text], i) => {
          const on = i === step;
          return (
            <li key={title}>
              <button type="button" aria-pressed={on} onClick={() => setStep(i)} className="group flex w-full gap-4 py-4 text-left">
                <span className={`num mt-0.5 grid size-7 shrink-0 place-items-center rounded-full border-[1.5px] text-[13px] font-semibold ${on ? "border-graphite bg-graphite text-surface" : "border-ink/60 text-ink group-hover:border-ink"}`}>{i + 1}</span>
                <span>
                  <span className="flex flex-wrap items-center gap-x-3 gap-y-1">
                    <span className={`font-display text-xl font-semibold [font-stretch:82%] ${on ? "" : "text-lead group-hover:text-graphite"}`}>{title}</span>
                    {i === 0 && <span className="rounded-full bg-ink-soft px-2.5 py-0.5 text-[12px] font-medium text-ink">MCP desteği</span>}
                  </span>
                  {on && <span className="mt-1 block max-w-[58ch] text-[15px]">{text}</span>}
                </span>
              </button>
            </li>
          );
        })}
      </ol>
      <div>
        <div aria-hidden className="paper flex min-h-[19rem] items-center rounded-xl bg-[#eceee9] p-6 text-[#262a2e]">
          <AnimatePresence mode="wait" initial={false}>
            <motion.div key={step} className="w-full" initial={reduce ? false : { opacity: 0 }} animate={{ opacity: 1 }} exit={reduce ? undefined : { opacity: 0 }} transition={{ duration: 0.15 }}>
              <Stage step={step} reduce={reduce} />
            </motion.div>
          </AnimatePresence>
        </div>
        <button type="button" onClick={() => setStep((s) => (s + 1) % STEPS.length)} className="mt-3 text-[13px] text-lead underline decoration-rule underline-offset-4 hover:text-graphite">
          {step < STEPS.length - 1 ? "Sonraki adım" : "Baştan göster"}
        </button>
      </div>
    </div>
  );
}
