"use client";

import { animate, AnimatePresence, motion, useInView, useMotionValue, useReducedMotion, useTransform } from "motion/react";
import { useEffect, useRef, useState } from "react";

/**
 * Açılışın tek kendiliğinden oynayan sahnesi: uygulama penceresi beş ekranı sırayla gösterir.
 * Özet → Takibat → Soru hazırlama → Optik okutma → Rapor. Soru hazırlamada kurulan tarama sınavı
 * optik okutmada okunur, sonucu raporla veliye gider. Her sahne kendi hareketi bitip okunacak kadar
 * durunca (ms) sonrakine geçer. Sekmeye tıklanınca ya da Durdur'a basılınca durur; hareket azaltılmışsa hiç oynamaz.
 */
const SCENES = [
  { key: "ozet", tab: "Özet", menu: "Özet", ms: 6500 },
  { key: "takip", tab: "Takibat", menu: "Öğrenciler", ms: 6500 },
  { key: "soru", tab: "Soru hazırlama", menu: "Soru havuzu", ms: 6000 },
  { key: "optik", tab: "Optik okutma", menu: "Denemeler", ms: 7500 },
  { key: "rapor", tab: "Rapor", menu: "Veli raporları", ms: 7000 },
] as const;
type SceneKey = (typeof SCENES)[number]["key"];

const MENU = ["Özet", "Yoklama", "Öğrenciler", "Denemeler", "Soru havuzu", "Veli raporları"];

const tr = (v: number, digits = 0) => v.toLocaleString("tr-TR", { minimumFractionDigits: digits, maximumFractionDigits: digits });

function CountUp({ to, digits = 0, prefix = "", suffix = "", reduce }: { to: number; digits?: number; prefix?: string; suffix?: string; reduce: boolean | null }) {
  const mv = useMotionValue(reduce ? to : 0);
  const text = useTransform(mv, (v) => `${prefix}${tr(v, digits)}${suffix}`);
  useEffect(() => {
    if (reduce) return;
    const c = animate(mv, to, { duration: 1.1, ease: "easeOut", delay: 0.15 });
    return () => c.stop();
  }, [mv, to, reduce]);
  return <motion.span className="num">{text}</motion.span>;
}

const rise = (reduce: boolean | null, delay: number) => ({
  initial: reduce ? false : ({ opacity: 0, y: 8 } as const),
  animate: { opacity: 1, y: 0 },
  transition: { delay: reduce ? 0 : delay, duration: 0.35, ease: "easeOut" as const },
});

/* ---------- 1. Özet ---------- */

function Summary({ reduce }: { reduce: boolean | null }) {
  const stats: { label: string; node: React.ReactNode; sub: string }[] = [
    { label: "Bugünün dersleri", node: <CountUp to={14} reduce={reduce} />, sub: "12'sinin yoklaması alındı" },
    { label: "Devam", node: <CountUp to={96} prefix="%" reduce={reduce} />, sub: "son 30 gün" },
    { label: "Ödev", node: <CountUp to={88} prefix="%" reduce={reduce} />, sub: "yapılma oranı" },
    { label: "LGS Deneme 3", node: <CountUp to={61.4} digits={1} reduce={reduce} />, sub: "ortalama net" },
  ];
  const attention: [string, string, string][] = [
    ["Emre T.", "8-A", "Matematik: 2. yazılı 64 (1. yazılı 93)"],
    ["Can Ö.", "10-B", "Özürsüz devamsızlık 9 gün, sınır 10"],
    ["Mert Y.", "8-B", "Son 4 fen ödevinin 3'ünü yapmadı"],
  ];
  return (
    <div>
      <div className="grid grid-cols-2 gap-x-6 gap-y-4 border-b border-black/10 pb-5 lg:grid-cols-4">
        {stats.map((s, i) => (
          <motion.div key={s.label} {...rise(reduce, i * 0.08)}>
            <p className="text-[12px] text-[#5f656c]">{s.label}</p>
            <p className="font-display text-[2rem] leading-none font-semibold [font-stretch:85%]">{s.node}</p>
            <p className="mt-1 text-[11px] text-[#5f656c]">{s.sub}</p>
          </motion.div>
        ))}
      </div>
      <div className="mt-5 grid gap-6 lg:grid-cols-[minmax(0,1fr)_13rem]">
        <div>
          <p className="text-[13px] font-semibold">Dikkat isteyenler</p>
          <ul className="mt-2 divide-y divide-black/10 border-y border-black/10">
            {attention.map(([n, c, why], i) => (
              <motion.li key={n} {...rise(reduce, 0.9 + i * 0.45)} className="flex flex-wrap items-baseline gap-x-3 py-2.5 text-[13px]">
                <span className="font-semibold text-[#a03d62]">{n}</span>
                <span className="text-[#5f656c]">{c}</span>
                <span className="basis-full sm:basis-auto">{why}</span>
              </motion.li>
            ))}
          </ul>
        </div>
        <div className="max-lg:hidden">
          <p className="text-[13px] font-semibold">Önümüzdeki 7 gün</p>
          <ul className="mt-2 space-y-2 text-[12px]">
            {[
              ["Perşembe", "LGS Deneme 4"],
              ["Cuma", "10-A Fizik yazılısı"],
              ["Cumartesi", "Veli toplantısı"],
            ].map(([d, e], i) => (
              <motion.li key={e} {...rise(reduce, 1.2 + i * 0.15)} className="border-l-2 border-[#a03d62]/50 pl-2.5">
                <span className="block text-[#5f656c]">{d}</span>
                {e}
              </motion.li>
            ))}
          </ul>
        </div>
      </div>
    </div>
  );
}

/* ---------- 3. Soru hazırlama ---------- */

const QUESTIONS = [
  "(0,5)⁻² · 2,5 işleminin sonucu kaçtır?",
  "2⁵ · 2⁻³ ifadesi hangisine eşittir?",
  "0,00042 sayısının bilimsel gösterimi hangisidir?",
  "(−3)⁴ ile −3⁴ arasındaki fark kaçtır?",
  "10⁻² · 10⁵ işleminin sonucu kaçtır?",
];
const PICKED = [0, 2, 3];

function QuestionBuild({ reduce }: { reduce: boolean | null }) {
  const [picked, setPicked] = useState<number[]>(reduce ? PICKED : []);
  useEffect(() => {
    if (reduce) return;
    const t = PICKED.map((q, i) => setTimeout(() => setPicked((p) => [...p, q]), 700 + i * 650));
    return () => t.forEach(clearTimeout);
  }, [reduce]);
  const done = picked.length === PICKED.length;
  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_15rem]">
      <div>
        <div className="flex flex-wrap items-center gap-2 text-[12px]">
          <span className="rounded-full bg-[#eceee9] px-2.5 py-0.5">Matematik, 8. sınıf</span>
          <span className="rounded-full bg-[#eceee9] px-2.5 py-0.5">Üslü ifadeler</span>
          <span className="text-[#5f656c]">48 onaylı soru</span>
        </div>
        <ul className="mt-3 divide-y divide-black/10 border-y border-black/10">
          {QUESTIONS.map((q, i) => {
            const on = picked.includes(i);
            return (
              <li key={q} className={`flex items-center gap-3 py-2.5 text-[13px] transition-colors duration-300 ${on ? "bg-[#f4e6eb]/50" : ""}`}>
                <span className={`grid size-4 shrink-0 place-items-center rounded border transition-colors duration-200 ${on ? "border-[#262a2e] bg-[#262a2e]" : "border-black/30"}`}>
                  {on && (
                    <svg viewBox="0 0 16 16" className="size-3 text-white">
                      <motion.path d="M3 8.5l3.2 3L13 4.5" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" initial={reduce ? false : { pathLength: 0 }} animate={{ pathLength: 1 }} transition={{ duration: 0.2 }} />
                    </svg>
                  )}
                </span>
                <span className="min-w-0 truncate">{q}</span>
              </li>
            );
          })}
        </ul>
        <p className="mt-3 text-[13px]">
          <b className="num">{picked.length}</b> soru seçildi
        </p>
      </div>
      <div className="rounded bg-white p-3 shadow-[0_1px_0_rgba(0,0,0,.08),0_12px_30px_-18px_rgba(0,0,0,.4)] ring-1 ring-black/5">
        <p className="flex justify-between border-b border-black/15 pb-1.5 text-[10px] font-semibold">
          <span>8. sınıf tarama sınavı</span>
          <span>A kitapçığı</span>
        </p>
        <ol className="mt-2 min-h-[9.5rem] space-y-2.5 text-[10px] leading-snug">
          <AnimatePresence initial={false}>
            {picked.map((q, i) => (
              <motion.li key={q} initial={reduce ? false : { opacity: 0, x: -16 }} animate={{ opacity: 1, x: 0 }} transition={{ duration: 0.3 }}>
                <b className="num mr-1">{i + 1}.</b>
                {QUESTIONS[q]}
                <span className="num mt-0.5 flex gap-3 text-[#5f656c]">
                  <span>A)</span>
                  <span>B)</span>
                  <span>C)</span>
                  <span>D)</span>
                </span>
              </motion.li>
            ))}
          </AnimatePresence>
        </ol>
        <AnimatePresence>
          {done && (
            <motion.p initial={reduce ? false : { opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.3 }} className="mt-2 rounded bg-[#262a2e] py-1.5 text-center text-[11px] font-medium text-white">
              A ve B kitapçığı, optik form hazır
            </motion.p>
          )}
        </AnimatePresence>
      </div>
    </div>
  );
}

/* ---------- 2. Takibat ---------- */

/** Başarı skoru, 12 hafta: düzenli gider, son üç haftada düşer. */
const SCORE = [72, 74, 73, 76, 78, 77, 79, 80, 78, 71, 66, 62];

function Tracking({ reduce }: { reduce: boolean | null }) {
  const W = 560;
  const H = 150;
  const min = 55;
  const max = 85;
  const pts = SCORE.map((v, i) => [(i / (SCORE.length - 1)) * W, H - ((v - min) / (max - min)) * H] as const);
  const d = pts.map(([x, y], i) => `${i ? "L" : "M"}${x.toFixed(1)},${y.toFixed(1)}`).join(" ");
  const [lx, ly] = pts[pts.length - 1];
  const parts: [string, number, boolean][] = [
    ["Deneme", 74, false],
    ["Ödev", 58, true],
    ["Devam", 92, false],
    ["Okul notu", 61, true],
  ];
  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_14rem]">
      <div>
        <div className="flex flex-wrap items-baseline gap-x-3">
          <p className="font-display text-xl font-semibold [font-stretch:85%]">Emre T.</p>
          <p className="text-[13px] text-[#5f656c]">8-A, başarı skoru</p>
          <p className="num ml-auto font-display text-[1.6rem] leading-none font-semibold text-[#a03d62] [font-stretch:85%]">
            <CountUp to={62} reduce={reduce} />
          </p>
        </div>
        <svg viewBox={`-6 -8 ${W + 12} ${H + 16}`} className="mt-3 w-full overflow-visible" aria-hidden>
          {[0, 0.5, 1].map((f) => (
            <line key={f} x1="0" x2={W} y1={f * H} y2={f * H} stroke="rgba(0,0,0,.08)" />
          ))}
          <motion.rect x={(9 / 11) * W - 6} y="-8" width={(2 / 11) * W + 12} height={H + 16} rx="6" fill="#f4e6eb" initial={reduce ? false : { opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: reduce ? 0 : 1.6 }} />
          <motion.path d={d} fill="none" stroke="#262a2e" strokeWidth="2.5" strokeLinejoin="round" strokeLinecap="round" initial={reduce ? false : { pathLength: 0 }} animate={{ pathLength: 1 }} transition={{ duration: 1.5, ease: "easeInOut" }} />
          <motion.circle cx={lx} cy={ly} r="5" fill="#a03d62" initial={reduce ? false : { scale: 0 }} animate={{ scale: 1 }} transition={{ delay: reduce ? 0 : 1.5, type: "spring", stiffness: 400, damping: 15 }} />
        </svg>
        <p className="mt-1 flex justify-between text-[11px] text-[#5f656c]" aria-hidden>
          <span>Eylül</span>
          <span>Aralık</span>
        </p>
        <motion.p {...rise(reduce, 2)} className="mt-3 border-l-2 border-[#a03d62] pl-3 text-[13px]">
          Son üç haftada düşüşte: matematik yazılısı 93&apos;ten 64&apos;e indi, iki ödev eksik.
        </motion.p>
      </div>
      <div>
        <p className="text-[13px] font-semibold">Skoru oluşturan</p>
        <ul className="mt-3 space-y-2.5 text-[12px]">
          {parts.map(([label, v, low], i) => (
            <li key={label}>
              <span className="flex justify-between">
                <span>{label}</span>
                <span className={`num ${low ? "font-semibold text-[#a03d62]" : "text-[#5f656c]"}`}>{v}</span>
              </span>
              <span className="mt-1 block h-1.5 overflow-hidden rounded-full bg-black/10">
                <motion.span className={`block h-full rounded-full ${low ? "bg-[#a03d62]" : "bg-[#262a2e]"}`} initial={reduce ? false : { width: 0 }} animate={{ width: `${v}%` }} transition={{ delay: reduce ? 0 : 0.4 + i * 0.12, duration: 0.6, ease: "easeOut" }} />
              </span>
            </li>
          ))}
        </ul>
        <motion.p {...rise(reduce, 2.4)} className="mt-5 text-[12px] text-[#5f656c]">
          Emre T. bu sabah Özet&apos;te, dikkat isteyenler listesinde.
        </motion.p>
      </div>
    </div>
  );
}

/* ---------- 4. Optik okutma ---------- */

/** Soru hazırlamada kurulan tarama sınavının kişisel formları; net = doğru − yanlış / 3. */
const READS: [string, string, number][] = [
  ["Emre T.", "8-A", 13.67],
  ["Yusuf A.", "8-A", 17.33],
  ["Ahmet K.", "8-A", 15],
  ["Mert Y.", "8-B", 11.33],
  ["Ömer D.", "8-B", 16.67],
];
const ALREADY_READ = 21;
const PASS_MS = 600;

function OpticRead({ reduce }: { reduce: boolean | null }) {
  const [read, setRead] = useState(reduce ? READS.length : 0);
  const [sorted, setSorted] = useState(!!reduce);
  useEffect(() => {
    if (reduce) return;
    const t = READS.map((_, i) => setTimeout(() => setRead(i + 1), 400 + (i + 1) * PASS_MS));
    t.push(setTimeout(() => setSorted(true), 400 + READS.length * PASS_MS + 700));
    return () => t.forEach(clearTimeout);
  }, [reduce]);
  const sheet = Math.min(read, READS.length - 1);
  const rows = READS.slice(0, read);
  const list = sorted ? [...rows].sort((x, y) => y[2] - x[2]) : rows;
  const scanning = read < READS.length;
  return (
    <div className="grid gap-6 sm:grid-cols-[13rem_minmax(0,1fr)]">
      <div className="relative self-start rounded-md bg-[#eceee9] p-3">
        <div className="rounded bg-white p-2.5 shadow-[0_1px_0_rgba(0,0,0,.08)]">
          <p className="text-[9px] text-[#5f656c]">8. sınıf tarama sınavı, A kitapçığı</p>
          <AnimatePresence mode="wait" initial={false}>
            <motion.div key={sheet} initial={reduce ? false : { opacity: 0.2 }} animate={{ opacity: 1 }} transition={{ duration: 0.15 }}>
              <p className="mb-2 text-[11px] font-semibold">
                {READS[sheet][0]} <span className="font-normal text-[#5f656c]">{READS[sheet][1]}</span>
              </p>
              <div className="grid grid-cols-2 gap-x-3 gap-y-1">
                {Array.from({ length: 10 }, (_, q) => (
                  <div key={q} className="flex items-center gap-1">
                    <span className="num w-3 text-right text-[8px] text-[#a03d62]">{q + 1}</span>
                    {[0, 1, 2, 3].map((o) => (
                      <span key={o} className="relative size-2.5 rounded-full border border-[#a03d62]/60">
                        {(q * 3 + sheet * 2 + (q % 3)) % 4 === o && <span className="absolute inset-[1.5px] rounded-full bg-[#262a2e]" />}
                      </span>
                    ))}
                  </div>
                ))}
              </div>
              <p className="mt-2.5 flex gap-[3px]" aria-hidden>
                {Array.from({ length: 14 }, (_, i) => (
                  <span key={i} className={`h-2.5 w-1 ${(i * 7 + sheet * 3) % 5 < 2 ? "bg-[#262a2e]" : "bg-black/10"}`} />
                ))}
              </p>
            </motion.div>
          </AnimatePresence>
        </div>
        {!reduce && scanning && (
          <motion.span
            aria-hidden
            className="absolute inset-x-2 h-0.5 bg-[#a03d62] shadow-[0_0_10px_2px_rgba(160,61,98,.45)]"
            initial={{ top: "6%" }}
            animate={{ top: ["6%", "94%"] }}
            transition={{ duration: PASS_MS / 1000, ease: "linear", repeat: Infinity, delay: 0.4 }}
          />
        )}
        <span aria-hidden className="absolute top-1 left-1 size-3.5 border-t-2 border-l-2 border-[#262a2e]" />
        <span aria-hidden className="absolute top-1 right-1 size-3.5 border-t-2 border-r-2 border-[#262a2e]" />
        <span aria-hidden className="absolute bottom-1 left-1 size-3.5 border-b-2 border-l-2 border-[#262a2e]" />
        <span aria-hidden className="absolute right-1 bottom-1 size-3.5 border-r-2 border-b-2 border-[#262a2e]" />
        <p className="mt-2 text-center text-[10px] text-[#5f656c]">Numara alttaki kimlik şeridinden okunur</p>
      </div>
      <div>
        <div className="flex flex-wrap items-baseline justify-between gap-x-4">
          <p className="text-[13px] font-semibold">{sorted ? "Sıralı sonuç listesi" : "Okunan formlar"}</p>
          <p className="text-[12px] text-[#5f656c]">
            <b className="num text-[#262a2e]">{ALREADY_READ + read}</b> / 26 form
          </p>
        </div>
        <ul className="mt-2 divide-y divide-black/10 border-y border-black/10 text-[13px]">
          {list.map(([n, c, net], i) => (
            <motion.li key={n} layout={!reduce} initial={reduce ? false : { opacity: 0, x: -10 }} animate={{ opacity: 1, x: 0 }} transition={{ duration: 0.3, layout: { type: "spring", stiffness: 300, damping: 30 } }} className="flex items-baseline gap-3 py-2">
              <span className="num w-4 text-[12px] text-[#5f656c]">{sorted ? `${i + 1}.` : ""}</span>
              <span className="font-medium">{n}</span>
              <span className="text-[12px] text-[#5f656c]">{c}</span>
              <span className="num ml-auto">{tr(net, 2)} net</span>
            </motion.li>
          ))}
        </ul>
        <AnimatePresence>
          {sorted && (
            <motion.p initial={reduce ? false : { opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: reduce ? 0 : 0.5 }} className="mt-4 rounded bg-[#262a2e] py-1.5 text-center text-[12px] font-medium text-white">
              26 form okundu, sıralı liste hazır
            </motion.p>
          )}
        </AnimatePresence>
      </div>
    </div>
  );
}

/* ---------- 5. Rapor ---------- */

const REPORT: [string, string][] = [
  ["Deneme", "Tarama sınavı 13,67 net, sınıf ortalaması 14,80"],
  ["Okul notu", "Matematik 2. yazılı 64"],
  ["Ödev", "5 ödevden 3'ünü yaptı, 2'si eksik"],
  ["Devam", "Bu hafta bütün derslere geldi"],
  ["Yaklaşan", "Perşembe, LGS Deneme 4"],
];

function Report({ reduce }: { reduce: boolean | null }) {
  const [sent, setSent] = useState(!!reduce);
  useEffect(() => {
    if (reduce) return;
    const t = setTimeout(() => setSent(true), 3600);
    return () => clearTimeout(t);
  }, [reduce]);
  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_15rem]">
      <div>
        <p className="text-[12px] text-[#5f656c]">Veli raporu, 8–14 Aralık</p>
        <p className="font-display text-xl font-semibold [font-stretch:85%]">Emre T., 8-A</p>
        <dl className="mt-3 divide-y divide-black/10 border-y border-black/10 text-[13px]">
          {REPORT.map(([k, v], i) => (
            <motion.div key={k} {...rise(reduce, 0.15 + i * 0.18)} className="grid grid-cols-[6rem_minmax(0,1fr)] gap-3 py-2">
              <dt className="text-[#5f656c]">{k}</dt>
              <dd className={i === 1 ? "font-medium text-[#a03d62]" : ""}>{v}</dd>
            </motion.div>
          ))}
        </dl>
      </div>
      <div>
        <p className="text-[13px] font-semibold">Veliye gidecek mesaj</p>
        <motion.div {...rise(reduce, 1.2)} className="mt-2 rounded-lg rounded-tl-none bg-[#e7f3e4] px-3.5 py-3 text-[13px] leading-relaxed">
          Sayın veli, Emre&apos;nin 8–14 Aralık raporu hazır. <span className="font-medium text-[#1f6f43] underline underline-offset-2">Raporu aç</span>
          {sent && <span className="mt-1 block text-right text-[11px] text-[#5f656c]">16:40 ✓✓</span>}
        </motion.div>
        <motion.div layout={!reduce} className={`mt-4 flex items-center justify-center gap-2 rounded-md py-2 text-[13px] font-medium transition-colors duration-300 ${sent ? "bg-[#f4e6eb] text-[#a03d62]" : "bg-[#262a2e] text-white"}`}>
          {sent && (
            <svg viewBox="0 0 16 16" className="size-4">
              <motion.path d="M3 8.5l3.2 3L13 4.5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" initial={reduce ? false : { pathLength: 0 }} animate={{ pathLength: 1 }} transition={{ duration: 0.3 }} />
            </svg>
          )}
          {sent ? "Gönderildi" : "WhatsApp ile gönder"}
        </motion.div>
        <AnimatePresence>
          {sent && (
            <motion.p initial={reduce ? false : { opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: reduce ? 0 : 0.3 }} className="mt-3 text-[12px] text-[#5f656c]">
              Veli raporu telefonda açar, uygulama indirmez. Gönderim kayda geçti.
            </motion.p>
          )}
        </AnimatePresence>
      </div>
    </div>
  );
}

/* ---------- Pencere ---------- */

export default function ProductHero() {
  const reduce = useReducedMotion();
  const ref = useRef<HTMLDivElement>(null);
  const inView = useInView(ref, { amount: 0.3 });
  const [scene, setScene] = useState<SceneKey>("ozet");
  const [auto, setAuto] = useState(true);
  const playing = auto && !reduce && inView;
  const current = SCENES.find((s) => s.key === scene) ?? SCENES[0];

  useEffect(() => {
    if (!playing) return;
    const t = setTimeout(() => {
      const i = SCENES.findIndex((s) => s.key === scene);
      setScene(SCENES[(i + 1) % SCENES.length].key);
    }, current.ms);
    return () => clearTimeout(t);
  }, [playing, scene, current.ms]);

  return (
    <div ref={ref}>
      <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-3">
        <div role="tablist" aria-label="Uygulamadan ekranlar" className="flex flex-wrap gap-x-6 gap-y-2 sm:gap-x-8">
          {SCENES.map((s) => {
            const on = s.key === scene;
            return (
              <button
                key={s.key}
                role="tab"
                type="button"
                aria-selected={on}
                aria-controls="hero-ekran"
                onClick={() => {
                  setAuto(false);
                  setScene(s.key);
                }}
                className={`relative pb-2.5 font-display text-lg font-semibold [font-stretch:85%] sm:text-xl ${on ? "text-graphite" : "text-lead hover:text-graphite"}`}
              >
                {s.tab}
                <span className="absolute inset-x-0 bottom-0 h-[3px] overflow-hidden rounded-full bg-rule">
                  {on &&
                    (playing ? (
                      <motion.span key={`${s.key}-run`} className="block h-full bg-ink" initial={{ width: "0%" }} animate={{ width: "100%" }} transition={{ duration: s.ms / 1000, ease: "linear" }} />
                    ) : (
                      <span className="block h-full w-full bg-ink" />
                    ))}
                </span>
              </button>
            );
          })}
        </div>
        {!reduce && (
          <button type="button" onClick={() => setAuto((a) => !a)} className="mb-2.5 inline-flex items-center gap-1.5 text-[13px] text-lead hover:text-graphite">
            <svg viewBox="0 0 12 12" className="size-3" aria-hidden>
              {auto ? (
                <path d="M3 2h2v8H3zM7 2h2v8H7z" fill="currentColor" />
              ) : (
                <path d="M3 1.5v9l7.5-4.5z" fill="currentColor" />
              )}
            </svg>
            {auto ? "Durdur" : "Oynat"}
          </button>
        )}
      </div>

      <div id="hero-ekran" role="tabpanel" aria-label={current.tab} className="paper mt-5 overflow-hidden rounded-xl bg-white text-[#262a2e] shadow-[0_30px_60px_-30px_rgba(38,42,46,.35)] ring-1 ring-black/10">
        <div className="flex items-center gap-2 border-b border-black/10 bg-[#f3f4f1] px-4 py-2.5" aria-hidden>
          <span className="size-2.5 rounded-full bg-black/15" />
          <span className="size-2.5 rounded-full bg-black/15" />
          <span className="size-2.5 rounded-full bg-black/15" />
          <span className="ml-3 rounded bg-white px-3 py-0.5 text-[11px] text-[#5f656c] ring-1 ring-black/5">derstakip / {current.menu}</span>
        </div>
        <div className="grid min-h-[25rem] md:grid-cols-[11.5rem_minmax(0,1fr)]">
          <nav aria-hidden className="border-r border-black/10 bg-[#f3f4f1] px-3 py-4 text-[13px] max-md:hidden">
            <p className="mb-3 flex items-center gap-1.5 px-2 font-display font-semibold [font-stretch:85%]">
              <span className="flex gap-0.5">
                {[0, 1, 2].map((i) => (
                  <span key={i} className={`size-1.5 rounded-full ${i === 1 ? "bg-[#262a2e]" : "border border-[#a03d62]"}`} />
                ))}
              </span>
              Örnek Kurum
            </p>
            <ul className="space-y-0.5">
              {MENU.map((m) => {
                const on = m === current.menu;
                return (
                  <li key={m} className="relative rounded-md px-2 py-1.5">
                    {on && <motion.span layoutId="hero-menu" className="absolute inset-0 rounded-md bg-white ring-1 ring-[#a03d62]/40" transition={{ type: "spring", stiffness: 400, damping: 34 }} />}
                    <span className={`relative ${on ? "font-semibold" : "text-[#5f656c]"}`}>{m}</span>
                  </li>
                );
              })}
            </ul>
          </nav>
          <div className="p-5 sm:p-7">
            <AnimatePresence mode="wait" initial={false}>
              <motion.div key={scene} initial={reduce ? false : { opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={reduce ? undefined : { opacity: 0, y: -10 }} transition={{ duration: 0.25 }}>
                {scene === "ozet" && <Summary reduce={reduce} />}
                {scene === "takip" && <Tracking reduce={reduce} />}
                {scene === "soru" && <QuestionBuild reduce={reduce} />}
                {scene === "optik" && <OpticRead reduce={reduce} />}
                {scene === "rapor" && <Report reduce={reduce} />}
              </motion.div>
            </AnimatePresence>
          </div>
        </div>
      </div>
    </div>
  );
}
