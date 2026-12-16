"use client";

import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { useId, useState } from "react";

/** "Girmesi kolay": giriş yolu seçilir, telefon ekranı o yolun kısa sahnesini oynatır. */
type Way = { key: string; label: string; text: string };

const WAYS: Way[] = [
  { key: "yoklama", label: "Telefondan yoklama", text: "Günün programı hazır gelir. Gelmeyene dokunulur, gerisi geldi sayılır; yoklama birkaç saniyede biter." },
  { key: "optik", label: "Optik formu telefonla okutun", text: "Optik form sistemden basılır. Cevap kâğıdı telefonun kamerasıyla okunur; öğrenci ve kitapçık formdan tanınır." },
  { key: "excel", label: "Excel'den toplu aktarın", text: "Öğrenci listesi, okul notları ve resmî sonuçlar Excel'den gelir. Önizleme hatalı satırı kaydetmeden önce gösterir." },
  { key: "not", label: "Kaydet ve sonraki", text: "Sözlü ve şifâhî puanı cetvelden seçin, sıradaki öğrenciye geçin. Değerlendirilmeyen öğrenci uyarılır." },
];

const item = (reduce: boolean | null, i: number) => ({
  initial: reduce ? false : ({ opacity: 0, y: 6 } as const),
  animate: { opacity: 1, y: 0 },
  transition: { delay: reduce ? 0 : 0.15 + i * 0.22, duration: 0.25 },
});

function Bubble({ on, delay, reduce }: { on: boolean; delay: number; reduce: boolean | null }) {
  return (
    <span className="relative grid size-3.5 shrink-0 place-items-center rounded-full border border-[#a03d62]/60">
      {on && <motion.span className="absolute inset-[2px] rounded-full bg-[#262a2e]" initial={reduce ? false : { scale: 0.2, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ delay: reduce ? 0 : delay, duration: 0.18 }} />}
    </span>
  );
}

function Attendance({ reduce }: { reduce: boolean | null }) {
  const rows = ["Emre T.", "Yusuf A.", "Ahmet K.", "Mert Y.", "Ömer D."];
  return (
    <div>
      <p className="text-[12px] text-[#5f656c]">Salı, 3. ders</p>
      <p className="font-semibold">8-A Matematik</p>
      <ul className="mt-3 divide-y divide-black/10 border-y border-black/10 text-[13px]">
        {rows.map((r, i) => {
          const absent = i === 2;
          return (
            <motion.li key={r} {...item(reduce, i)} className="flex items-center justify-between py-2">
              <span className={absent ? "font-medium text-[#a03d62]" : ""}>{r}</span>
              <span className={`rounded-full px-2 py-0.5 text-[11px] ${absent ? "bg-[#f4e6eb] text-[#a03d62]" : "text-[#5f656c]"}`}>{absent ? "Gelmedi" : "Geldi"}</span>
            </motion.li>
          );
        })}
      </ul>
      <motion.div {...item(reduce, 6)} className="mt-4 rounded-md bg-[#262a2e] py-2 text-center text-[13px] font-medium text-white">
        Yoklamayı kaydet
      </motion.div>
      <motion.p {...item(reduce, 8)} className="mt-2 text-center text-[11px] text-[#5f656c]">
        Ahmet&apos;in velisine bildirim hazır
      </motion.p>
    </div>
  );
}

function OpticScan({ reduce }: { reduce: boolean | null }) {
  const marks = ["CADB", "BDAC", "ACDB", "DBCA", "CBAD"];
  return (
    <div>
      <div className="relative overflow-hidden rounded-md bg-[#eceee9] p-3">
        <div className="rounded bg-white p-2.5 shadow-[0_1px_0_rgba(0,0,0,.08)]">
          <p className="mb-1.5 text-[10px] font-semibold">LGS Deneme 3, A kitapçığı</p>
          <div className="space-y-1">
            {marks.map((row, ri) => (
              <div key={ri} className="flex items-center gap-1.5">
                <span className="num w-3 text-right text-[9px] text-[#a03d62]">{ri + 1}</span>
                {"ABCD".split("").map((L) => (
                  <span key={L} className="relative size-3.5 rounded-full border border-[#a03d62]/60">
                    {row[ri % 4] === L && <span className="absolute inset-[2px] rounded-full bg-[#262a2e]" />}
                  </span>
                ))}
              </div>
            ))}
          </div>
        </div>
        {!reduce && (
          <motion.div
            aria-hidden
            className="absolute inset-x-2 h-0.5 bg-[#a03d62] shadow-[0_0_10px_2px_rgba(160,61,98,.45)]"
            initial={{ top: "8%", opacity: 0 }}
            animate={{ top: ["8%", "92%", "8%"], opacity: [0, 1, 0] }}
            transition={{ duration: 1.4, ease: "easeInOut" }}
          />
        )}
        <span aria-hidden className="absolute top-1.5 left-1.5 size-4 border-t-2 border-l-2 border-[#262a2e]" />
        <span aria-hidden className="absolute top-1.5 right-1.5 size-4 border-t-2 border-r-2 border-[#262a2e]" />
        <span aria-hidden className="absolute bottom-1.5 left-1.5 size-4 border-b-2 border-l-2 border-[#262a2e]" />
        <span aria-hidden className="absolute right-1.5 bottom-1.5 size-4 border-r-2 border-b-2 border-[#262a2e]" />
      </div>
      <motion.div {...item(reduce, 6)} className="mt-4 text-[13px]">
        <p className="font-semibold">Okundu: Ahmet K., A kitapçığı</p>
        <p className="num mt-1 text-[#5f656c]">
          Türkçe 8,67 &nbsp; Matematik 7,67 &nbsp; <b className="text-[#262a2e]">Net 16,33</b>
        </p>
      </motion.div>
      <motion.div {...item(reduce, 8)} className="mt-3 rounded-md bg-[#262a2e] py-2 text-center text-[13px] font-medium text-white">
        Sıradaki kâğıt
      </motion.div>
    </div>
  );
}

function ExcelImport({ reduce }: { reduce: boolean | null }) {
  const rows: [string, string, boolean][] = [
    ["Emre Tan", "8-A", true],
    ["Yusuf Aydın", "8-A", true],
    ["Ali Şen", "", false],
    ["Mert Yıldız", "8-B", true],
  ];
  return (
    <div className="text-[13px]">
      <div className="flex items-center gap-2 rounded-md border border-black/10 px-2.5 py-2">
        <span className="grid size-6 place-items-center rounded bg-[#eceee9] text-[10px] font-semibold">xlsx</span>
        <span>ogrenci-listesi.xlsx</span>
      </div>
      <table className="mt-3 w-full text-left text-[12px]">
        <thead className="text-[#5f656c]">
          <tr>
            <th className="py-1 font-normal">Ad soyad</th>
            <th className="py-1 font-normal">Sınıf</th>
          </tr>
        </thead>
        <tbody>
          {rows.map(([n, c, ok], i) => (
            <motion.tr key={n} {...item(reduce, i)} className={`border-t border-black/10 ${ok ? "" : "bg-[#f4e6eb] text-[#a03d62]"}`}>
              <td className="py-1.5 pl-1">{n}</td>
              <td className="py-1.5">{ok ? c : "boş"}</td>
            </motion.tr>
          ))}
        </tbody>
      </table>
      <motion.p {...item(reduce, 5)} className="mt-3 text-[12px] text-[#a03d62]">
        Satır 3: sınıf boş. Düzeltin ya da atlayın.
      </motion.p>
      <motion.div {...item(reduce, 7)} className="mt-3 rounded-md bg-[#262a2e] py-2 text-center text-[13px] font-medium text-white">
        37 öğrenciyi ekle
      </motion.div>
    </div>
  );
}

function ScoreNext({ reduce }: { reduce: boolean | null }) {
  const scores = [50, 60, 70, 80, 90, 100];
  return (
    <div className="text-[13px]">
      <p className="text-[12px] text-[#5f656c]">Sözlü notu, 8-A Türkçe</p>
      <motion.p {...item(reduce, 0)} className="mt-1 font-display text-xl font-semibold [font-stretch:82%]">
        Yusuf A.
      </motion.p>
      <p className="mt-0.5 text-[12px] text-[#5f656c]">12 öğrenciden 5.</p>
      <div className="mt-4 grid grid-cols-3 gap-2">
        {scores.map((s, i) => {
          const picked = s === 80;
          return (
            <motion.span
              key={s}
              initial={false}
              animate={picked && !reduce ? { backgroundColor: ["#ffffff", "#262a2e"], color: ["#262a2e", "#ffffff"] } : undefined}
              transition={{ delay: 0.9, duration: 0.2 }}
              className={`num rounded-md border border-black/15 py-2 text-center ${picked && reduce ? "bg-[#262a2e] text-white" : ""}`}
              style={{ zIndex: i }}
            >
              {s}
            </motion.span>
          );
        })}
      </div>
      <div className="mt-4 flex gap-1" aria-hidden>
        {Array.from({ length: 12 }, (_, i) => (
          <Bubble key={i} on={i < 5} delay={i < 4 ? 0 : 1.3} reduce={reduce} />
        ))}
      </div>
      <motion.div {...item(reduce, 6)} className="mt-4 rounded-md bg-[#262a2e] py-2 text-center text-[13px] font-medium text-white">
        Kaydet ve sonraki
      </motion.div>
    </div>
  );
}

export default function EntryDemo() {
  const [key, setKey] = useState(WAYS[0].key);
  const reduce = useReducedMotion();
  const name = useId();
  const way = WAYS.find((w) => w.key === key) ?? WAYS[0];
  return (
    <div className="grid items-start gap-10 md:grid-cols-[minmax(0,1fr)_17rem] lg:gap-16">
      <fieldset>
        <legend className="sr-only">Giriş yolu</legend>
        <ul className="divide-y divide-rule border-y border-rule">
          {WAYS.map((w) => {
            const on = w.key === key;
            return (
              <li key={w.key}>
                <label className="group flex cursor-pointer gap-4 py-4">
                  <input type="radio" name={name} value={w.key} checked={on} onChange={() => setKey(w.key)} className="peer sr-only" />
                  <span aria-hidden className="relative mt-1 grid size-[22px] shrink-0 place-items-center rounded-full border-[1.5px] border-ink/70 group-hover:border-ink peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-ink">
                    {on && <span className="sheet-mark absolute inset-[2.5px] rounded-full bg-graphite" />}
                  </span>
                  <span>
                    <span className={`block font-display text-xl font-semibold [font-stretch:82%] ${on ? "" : "text-lead group-hover:text-graphite"}`}>{w.label}</span>
                    {on && <span className="mt-1 block max-w-[58ch] text-[15px]">{w.text}</span>}
                  </span>
                </label>
              </li>
            );
          })}
        </ul>
      </fieldset>

      <div aria-hidden className="paper mx-auto w-[17rem] rounded-[2.2rem] bg-[#262a2e] p-2.5 shadow-[0_24px_48px_-24px_rgba(38,42,46,.45)]">
        <div className="h-[27rem] overflow-hidden rounded-[1.7rem] bg-white px-4 pt-7 pb-4 text-[#262a2e]">
          <AnimatePresence mode="wait" initial={false}>
            <motion.div key={way.key} initial={reduce ? false : { opacity: 0, x: 18 }} animate={{ opacity: 1, x: 0 }} exit={reduce ? undefined : { opacity: 0, x: -18 }} transition={{ duration: 0.2 }}>
              {way.key === "yoklama" && <Attendance reduce={reduce} />}
              {way.key === "optik" && <OpticScan reduce={reduce} />}
              {way.key === "excel" && <ExcelImport reduce={reduce} />}
              {way.key === "not" && <ScoreNext reduce={reduce} />}
            </motion.div>
          </AnimatePresence>
        </div>
      </div>
    </div>
  );
}
