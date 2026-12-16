"use client";

import { motion, useReducedMotion } from "motion/react";
import { useState } from "react";

/**
 * "Deneme biter, analiz hazır": deneme sayfasının Analiz sekmelerinden dördü. Görünüm seçilince ekran oynar.
 * Cevap benzerliği uygulamadaki uyarıyı taşır: benzerlik tek başına kopyayı kanıtlamaz.
 */
const VIEWS = [
  {
    key: "benzerlik",
    label: "Cevap benzerliği",
    text: "Aynı yanlış şıkları işaretleyen öğrenci çiftleri listelenir. Sınıfta herkesin yaptığı yaygın yanlışlar hesaba katılır; ortak yanlışı beklenenden fazla olan çift listenin başına gelir.",
  },
  {
    key: "konu",
    label: "Konu analizi",
    text: "Her konunun doğru oranı çıkar, en zayıf konu en üstte durur. Sınıf seçerek aynı tabloyu sınıf sınıf açarsınız.",
  },
  {
    key: "soru",
    label: "Soru analizi",
    text: "Her sorunun doğru oranı ve ayırt ediciliği hesaplanır. Ayırt ediciliği düşük soru zayıf olarak görünür; bir sonraki denemede onu değiştirirsiniz.",
  },
  {
    key: "sinif",
    label: "Sınıf ortalamaları",
    text: "Sınıfların net ortalaması yan yana gelir; hangi sınıfın geride kaldığını tek bakışta görürsünüz.",
  },
] as const;
type ViewKey = (typeof VIEWS)[number]["key"];

const tr = (v: number, digits = 0) => v.toLocaleString("tr-TR", { minimumFractionDigits: digits, maximumFractionDigits: digits });

/* ---------- Cevap benzerliği ---------- */

const KEY = "ACBDBACDABDCABCDBADC";
/** 1042: 7 yanlış. 1057: 8 yanlış; 1042'nin yanlışlarından 6'sında aynı şık. */
const FIRST = "ACDDBCCDBBDAADCDCAAC";
const SECOND = "ACDDBCBDBBDAADCDAAAC";
const SHARED = [...KEY].flatMap((k, q) => (FIRST[q] !== k && FIRST[q] === SECOND[q] ? [q] : []));

function Answer({ a, k, shared, delay, reduce }: { a: string; k: string; shared: boolean; delay: number; reduce: boolean | null }) {
  const wrong = a !== k;
  if (shared)
    return (
      <motion.span
        className="grid size-6 place-items-center rounded-full border border-[#a03d62] text-[11px] font-semibold"
        initial={reduce ? false : { backgroundColor: "rgba(160,61,98,0)", color: "#a03d62" }}
        animate={{ backgroundColor: "#a03d62", color: "#ffffff" }}
        transition={{ delay: reduce ? 0 : delay, duration: 0.2 }}
      >
        {a}
      </motion.span>
    );
  return <span className={`grid size-6 place-items-center rounded-full border text-[11px] ${wrong ? "border-[#a03d62] text-[#a03d62]" : "border-black/10 text-[#5f656c]"}`}>{a}</span>;
}

function Similarity({ reduce }: { reduce: boolean | null }) {
  const rowLabel = "flex items-center whitespace-nowrap";
  return (
    <div>
      <div className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1">
        <p className="font-semibold">LGS Deneme 4, Matematik, 8-A</p>
        <p className="text-[12px] text-[#5f656c]">13 öğrenci, 78 çift karşılaştırıldı</p>
      </div>
      <p className="sr-only">Cevap anahtarı ve iki öğrencinin cevapları: 20 sorunun 6&apos;sında iki öğrenci aynı yanlış şıkkı işaretlemiş.</p>
      <div aria-hidden className="-mx-1 mt-4 overflow-x-auto px-1 pb-1 max-sm:[mask-image:linear-gradient(to_right,black_80%,transparent)]">
        <div className="flex w-max gap-0.5">
          <div className="flex flex-col gap-1.5 py-1 pr-3 text-[12px]">
            <span className="h-4" />
            <span className={`${rowLabel} h-5 text-[#5f656c]`}>
              <span className="max-sm:hidden">Cevap anahtarı</span>
              <span className="sm:hidden">Anahtar</span>
            </span>
            <span className={`${rowLabel} h-6 font-medium`}>
              <span className="max-sm:hidden">Öğrenci&nbsp;</span>1042
            </span>
            <span className={`${rowLabel} h-6 font-medium`}>
              <span className="max-sm:hidden">Öğrenci&nbsp;</span>1057
            </span>
          </div>
          {[...KEY].map((k, q) => {
            const order = SHARED.indexOf(q);
            const shared = order >= 0;
            const delay = 0.35 + order * 0.28;
            return (
              <motion.div
                key={q}
                className="flex flex-col items-center gap-1.5 rounded-full px-0.5 py-1"
                initial={reduce || !shared ? false : { backgroundColor: "rgba(244,230,235,0)" }}
                animate={shared ? { backgroundColor: "#f4e6eb" } : undefined}
                transition={{ delay: reduce ? 0 : delay, duration: 0.2 }}
              >
                <span className="num h-4 text-[10px] leading-4 text-[#a03d62]">{q + 1}</span>
                <span className="num h-5 text-[12px] leading-5 text-[#5f656c]">{k}</span>
                <Answer a={FIRST[q]} k={k} shared={shared} delay={delay} reduce={reduce} />
                <Answer a={SECOND[q]} k={k} shared={shared} delay={delay + 0.08} reduce={reduce} />
              </motion.div>
            );
          })}
        </div>
      </div>
      <div className="mt-4 flex flex-wrap gap-x-5 gap-y-1 text-[11px] text-[#5f656c]" aria-hidden>
        <span className="flex items-center gap-1.5">
          <span className="size-3 rounded-full border border-black/15" />
          doğru
        </span>
        <span className="flex items-center gap-1.5">
          <span className="size-3 rounded-full border border-[#a03d62]" />
          yanlış
        </span>
        <span className="flex items-center gap-1.5">
          <span className="size-3 rounded-full bg-[#a03d62]" />
          ikisinde aynı yanlış şık
        </span>
      </div>
      <motion.p
        className="mt-4 text-[15px]"
        initial={reduce ? false : { opacity: 0, y: 6 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: reduce ? 0 : 0.5 + SHARED.length * 0.28, duration: 0.3 }}
      >
        1042&apos;nin 7 yanlışından <b className="num">{SHARED.length}</b>&apos;sı 1057 ile aynı şık. Bu çift 8-A listesinin başında.
      </motion.p>
      <p className="mt-2 max-w-[66ch] border-l-2 border-black/15 pl-3 text-[12px] text-[#5f656c]">
        Cevap benzerliği tek başına kopyayı kanıtlamaz. Bir eşleşmeyi değerlendirirken optik formu, kitapçığı ve salon bilgisini kontrol edin.
      </p>
    </div>
  );
}

/* ---------- Konu analizi ---------- */

const TOPICS: [string, number][] = [
  ["Basit olayların olma olasılığı", 41],
  ["Cebirsel ifadeler ve özdeşlikler", 58],
  ["Veri analizi", 66],
  ["Kareköklü ifadeler", 71],
  ["Üslü ifadeler", 82],
];

function Topics({ reduce }: { reduce: boolean | null }) {
  return (
    <div>
      <div className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1">
        <p className="font-semibold">LGS Deneme 4, Matematik, 8-A</p>
        <p className="text-[12px] text-[#5f656c]">Doğru oranı, düşükten yükseğe</p>
      </div>
      <ul className="mt-4 space-y-3 text-[13px]">
        {TOPICS.map(([name, rate], i) => {
          const weak = i === 0;
          return (
            <li key={name} className="grid items-center gap-x-4 gap-y-1 sm:grid-cols-[16rem_minmax(0,1fr)_3rem]">
              <span className={weak ? "font-semibold text-[#a03d62]" : ""}>{name}</span>
              <span className="h-2 overflow-hidden rounded-full bg-black/10">
                <motion.span
                  className={`block h-full rounded-full ${weak ? "bg-[#a03d62]" : "bg-[#262a2e]"}`}
                  initial={reduce ? false : { width: 0 }}
                  animate={{ width: `${rate}%` }}
                  transition={{ delay: reduce ? 0 : 0.1 + i * 0.1, duration: 0.6, ease: "easeOut" }}
                />
              </span>
              <span className={`num sm:text-right ${weak ? "font-semibold text-[#a03d62]" : "text-[#5f656c]"}`}>%{rate}</span>
            </li>
          );
        })}
      </ul>
      <p className="mt-5 text-[15px]">
        Sınıfın en zayıf konusu olasılık: soruların yalnızca <b className="num">%41</b>&apos;i doğru cevaplandı.
      </p>
    </div>
  );
}

/* ---------- Soru analizi ---------- */

/** Ayırt edicilik eşikleri deneme sayfasındakiyle aynı: 0,40 çok iyi, 0,30 iyi, 0,20 düzeltilebilir, altı zayıf. */
const ITEMS: [number, number, number][] = [
  [3, 38, 0.52],
  [7, 81, 0.34],
  [12, 55, 0.22],
  [16, 47, 0.08],
];
const grade = (d: number) => (d >= 0.4 ? "çok iyi" : d >= 0.3 ? "iyi" : d >= 0.2 ? "düzeltilebilir" : "zayıf");

function Items({ reduce }: { reduce: boolean | null }) {
  return (
    <div>
      <div className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1">
        <p className="font-semibold">LGS Deneme 4, Matematik</p>
        <p className="text-[12px] text-[#5f656c]">Seçilen dört soru</p>
      </div>
      <table className="mt-4 w-full max-w-2xl text-left text-[13px]">
        <thead className="text-[12px] text-[#5f656c]">
          <tr>
            <th className="pb-2 font-normal">Soru</th>
            <th className="pb-2 font-normal">Doğru oranı</th>
            <th className="pb-2 text-right font-normal">Ayırt edicilik</th>
          </tr>
        </thead>
        <tbody>
          {ITEMS.map(([no, rate, d], i) => {
            const weak = d < 0.2;
            return (
              <motion.tr
                key={no}
                className={`border-t border-black/10 ${weak ? "bg-[#f4e6eb]/60" : ""}`}
                initial={reduce ? false : { opacity: 0 }}
                animate={{ opacity: 1 }}
                transition={{ delay: reduce ? 0 : 0.1 + i * 0.15 }}
              >
                <td className="num py-2.5 pl-1 font-medium">{no}</td>
                <td className="py-2.5">
                  <span className="flex items-center gap-3">
                    <span className="h-1.5 w-24 overflow-hidden rounded-full bg-black/10 sm:w-40">
                      <motion.span
                        className="block h-full rounded-full bg-[#262a2e]"
                        initial={reduce ? false : { width: 0 }}
                        animate={{ width: `${rate}%` }}
                        transition={{ delay: reduce ? 0 : 0.2 + i * 0.15, duration: 0.5 }}
                      />
                    </span>
                    <span className="num text-[#5f656c]">%{rate}</span>
                  </span>
                </td>
                <td className={`py-2.5 pr-1 text-right ${weak ? "font-semibold text-[#a03d62]" : ""}`}>
                  <span className="num">{tr(d, 2)}</span> {grade(d)}
                </td>
              </motion.tr>
            );
          })}
        </tbody>
      </table>
      <p className="mt-4 max-w-[66ch] text-[12px] text-[#5f656c]">
        Ayırt edicilik, en başarılı %27 ile en başarısız %27 öğrencinin doğru oranı farkıdır. 16.&nbsp;soruyu iki grup da benzer oranda doğru yaptı; soru bilenle bilmeyeni ayırmıyor.
      </p>
    </div>
  );
}

/* ---------- Sınıf ortalamaları ---------- */

const CLASSES: [string, number][] = [
  ["8-A", 14.2],
  ["8-C", 13.9],
  ["8-B", 12.6],
];
/** Üç sınıfın ortalaması. */
const OVERALL = 13.57;

function Classes({ reduce }: { reduce: boolean | null }) {
  const max = 20;
  return (
    <div>
      <div className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1">
        <p className="font-semibold">LGS Deneme 4, Matematik</p>
        <p className="text-[12px] text-[#5f656c]">Net ortalaması, 20 sorudan</p>
      </div>
      <ul className="relative mt-10 space-y-4 text-[13px]">
        {CLASSES.map(([name, net], i) => {
          const low = net < OVERALL;
          return (
            <li key={name} className="grid grid-cols-[3rem_minmax(0,1fr)_3.5rem] items-center gap-4">
              <span className="font-semibold">{name}</span>
              <span className="relative h-5">
                <span className="absolute inset-y-0 left-0 w-full rounded bg-black/5" />
                <motion.span
                  className={`absolute inset-y-0 left-0 rounded ${low ? "bg-[#a03d62]" : "bg-[#262a2e]"}`}
                  initial={reduce ? false : { width: 0 }}
                  animate={{ width: `${(net / max) * 100}%` }}
                  transition={{ delay: reduce ? 0 : 0.1 + i * 0.12, duration: 0.6, ease: "easeOut" }}
                />
                <span className="absolute -inset-y-1.5 border-l-2 border-dashed border-[#262a2e]/50" style={{ left: `${(OVERALL / max) * 100}%` }}>
                  {i === 0 && <span className="absolute bottom-full mb-1 -translate-x-1/2 whitespace-nowrap text-[11px] text-[#5f656c]">Kurum ortalaması {tr(OVERALL, 2)}</span>}
                </span>
              </span>
              <span className={`num text-right ${low ? "font-semibold text-[#a03d62]" : ""}`}>{tr(net, 2)}</span>
            </li>
          );
        })}
      </ul>
      <p className="mt-5 text-[15px]">
        8-B kurum ortalamasının <b className="num">{tr(OVERALL - 12.6, 2)}</b> net altında.
      </p>
    </div>
  );
}

export default function ExamAnalysis() {
  const [key, setKey] = useState<ViewKey>("benzerlik");
  const reduce = useReducedMotion();
  const view = VIEWS.find((v) => v.key === key) ?? VIEWS[0];
  return (
    <div>
      <div className="flex flex-wrap gap-x-8 gap-y-2" role="group" aria-label="Analiz ekranı">
        {VIEWS.map((v) => {
          const on = v.key === key;
          return (
            <button
              key={v.key}
              type="button"
              aria-pressed={on}
              onClick={() => setKey(v.key)}
              className={`relative pb-2.5 font-display text-lg font-semibold [font-stretch:85%] sm:text-xl ${on ? "text-graphite" : "text-lead hover:text-graphite"}`}
            >
              {v.label}
              <span className={`absolute inset-x-0 bottom-0 h-[3px] rounded-full ${on ? "bg-ink" : "bg-rule"}`} />
            </button>
          );
        })}
      </div>
      <p className="mt-4 max-w-[62ch] text-[15px]" aria-live="polite">
        {view.text}
      </p>
      <div className="paper mt-6 rounded-xl bg-[#eceee9] p-3 sm:p-5">
        <motion.div
          key={view.key}
          className="min-h-[17rem] rounded-lg bg-white p-5 text-[#262a2e] shadow-[0_1px_0_rgba(0,0,0,.06)] sm:p-7"
          initial={reduce ? false : { opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ duration: 0.15 }}
        >
          {view.key === "benzerlik" && <Similarity reduce={reduce} />}
          {view.key === "konu" && <Topics reduce={reduce} />}
          {view.key === "soru" && <Items reduce={reduce} />}
          {view.key === "sinif" && <Classes reduce={reduce} />}
        </motion.div>
      </div>
    </div>
  );
}
