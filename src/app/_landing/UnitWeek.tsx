"use client";

import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { useId, useState } from "react";

/** Açılış sayfası: birim türü optik form balonuyla seçilir, o türün çalışma akışı gösterilir. */
type Unit = {
  key: string;
  label: string;
  who: string;
  rows: [string, string][];
};

const UNITS: Unit[] = [
  {
    key: "ortaokul",
    label: "Ortaokul",
    who: "Ortaokul öğrencilerini LGS'ye hazırlayan birimler için.",
    rows: [
      [
        "Deneme sonrası",
        "LGS denemesinin optik formlarını telefonla okutun ya da okuyucunun TXT dosyasını yükleyin. Sıralı liste, karneler ve konu analizi hazır olur.",
      ],
      [
        "Her derste",
        "Yoklamayı alın; gelmeyen öğrencilerin velilerine aynı gün bildirim gider.",
      ],
      [
        "Not girildikçe",
        "Önceki notuna göre 15 puan ve üzeri düşen öğrenciler ayrı listede görünür.",
      ],
      [
        "Haftada iki kez",
        "Veli raporu WhatsApp ile gider: denemeler, ödevler, devam ve yaklaşan sınavlar.",
      ],
    ],
  },
  {
    key: "lise",
    label: "Örgün lise",
    who: "Liseye giden öğrencilerin okul durumunu takip eden birimler için.",
    rows: [
      [
        "Yazılı haftası",
        "Okul yazılılarını ve performans görevlerini takvimde görün; notları Excel'den aktarın ya da elle girin.",
      ],
      [
        "Her hafta",
        "Okul devamsızlığını işleyin; özürsüz 10, toplam 30 gün sınırına yaklaşanlar öne çıkar.",
      ],
      [
        "Dönem ortası",
        "Notu ve devamsızlığıyla kalma riski taşıyan öğrencileri tek listede görün.",
      ],
      [
        "Deneme sonrası",
        "TYT ve AYT denemelerini optik formdan okutun, neti ve sıralamayı alın.",
      ],
    ],
  },
  {
    key: "acik",
    label: "Açık lise",
    who: "Açık lise öğrencilerini dönem sınavlarına hazırlayan birimler için.",
    rows: [
      [
        "Dönem başında",
        "Her öğrencinin dönemde alacağı dersleri seçin; kredi toplamı ve mezuniyete kalan kredi hesaplanır.",
      ],
      [
        "Her hafta",
        "Dönem denemesiyle hangi öğrencinin hangi derse hazır olduğunu üç renkli tabloda görün.",
      ],
      [
        "Sınav yaklaşırken",
        "Resmî sınav tarihini takvime ekleyin; Özet ekranı sınava kalan günü gösterir.",
      ],
      [
        "Sonuçlar gelince",
        "Resmî sınav sonuçlarını Excel'den alın, deneme sonuçlarıyla karşılaştırın.",
      ],
    ],
  },
  {
    key: "dahili",
    label: "Dahili ders",
    who: "Seviye ve devre düzeninde ders veren birimler için.",
    rows: [
      [
        "Her ders",
        "Ezberleri grup grup işaretleyin: verdi, eksik, veremedi. Teslimi geçen parça gecikmiş olarak işlenir.",
      ],
      [
        "Devre ortası",
        "Tahrirî imtihanı optik formla yapın ya da okuyucunun dosyasını yükleyin.",
      ],
      [
        "Devre sonunda",
        "Devre karnesini yazdırın: imtihan sonuçları, ezber durumu, devam ve hoca notu.",
      ],
      [
        "Seviye geçişi",
        "Sonuçlara göre önerilen geçişleri onaylayın, öğrencileri bir sonraki seviyeye toplu taşıyın.",
      ],
    ],
  },
];

/** Kâğıt rengi sabit balon: dolu, yarım ya da boş. Mini ekranlarda durum işareti. */
function Mark({
  v,
  delay,
  reduce,
}: {
  v: "1" | "h" | "0";
  delay: number;
  reduce: boolean | null;
}) {
  return (
    <span className="relative grid size-5 place-items-center overflow-hidden rounded-full border border-[#a03d62]/60">
      {v !== "0" && (
        <motion.span
          className={`absolute inset-[3px] rounded-full bg-[#262a2e] ${v === "h" ? "[clip-path:inset(0_50%_0_0)]" : ""}`}
          initial={reduce ? false : { scale: 0.2, opacity: 0 }}
          animate={{ scale: 1, opacity: 1 }}
          transition={{ delay: reduce ? 0 : delay, duration: 0.18 }}
        />
      )}
    </span>
  );
}

/** Satır × sütun balon tablosu: ezber çizelgesi ve hazırlık matrisi aynı dili konuşur. */
function MarkTable({
  title,
  sub,
  cols,
  rows,
  legend,
  reduce,
}: {
  title: string;
  sub: string;
  cols: string[];
  rows: [string, string][];
  legend: [string, string, string];
  reduce: boolean | null;
}) {
  return (
    <div>
      <p className="text-[12px] text-[#5f656c]">{sub}</p>
      <p className="font-semibold">{title}</p>
      <table className="mt-4 text-[12px]">
        <thead>
          <tr>
            <th />
            {cols.map((c) => (
              <th
                key={c}
                className="px-1 pb-2 text-center font-normal text-[#a03d62]"
              >
                {c}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map(([n, marks], ri) => (
            <tr key={n}>
              <td className="pr-3 py-1 text-[#5f656c]">{n}</td>
              {[...marks].map((m, ci) => (
                <td key={ci} className="px-1 py-1">
                  <Mark
                    v={m as "1" | "h" | "0"}
                    delay={0.1 + (ri * marks.length + ci) * 0.05}
                    reduce={reduce}
                  />
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
      <div className="mt-4 flex flex-wrap gap-x-4 gap-y-1 text-[11px] text-[#5f656c]">
        {legend.map((l, i) => (
          <span key={l} className="flex items-center gap-1.5">
            <Mark v={(["1", "h", "0"] as const)[i]} delay={0} reduce />
            {l}
          </span>
        ))}
      </div>
    </div>
  );
}

function Notice({ reduce }: { reduce: boolean | null }) {
  return (
    <div className="text-[13px]">
      <p className="text-[12px] text-[#5f656c]">Bugün gelmeyenler</p>
      <p className="font-semibold">Ahmet K., 8-A</p>
      <p className="mt-1 text-[#5f656c]">2. ve 3. derse gelmedi</p>
      <motion.div
        initial={reduce ? false : { opacity: 0, y: 10, scale: 0.97 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        transition={{ delay: reduce ? 0 : 0.35, duration: 0.3 }}
        className="mt-5 rounded-lg rounded-tl-none bg-[#e7f3e4] px-3.5 py-3 text-[13px] leading-relaxed"
      >
        Sayın veli, Ahmet bugün 2. ve 3. derse gelmedi. Bilginize sunarız.
        <span className="mt-1 block text-right text-[11px] text-[#5f656c]">
          16:42 ✓✓
        </span>
      </motion.div>
      <motion.p
        initial={reduce ? false : { opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ delay: reduce ? 0 : 0.9 }}
        className="mt-3 text-[12px] text-[#5f656c]"
      >
        WhatsApp&apos;tan gönderildi, kayda geçti.
      </motion.p>
    </div>
  );
}

function AbsenceLimit({ reduce }: { reduce: boolean | null }) {
  const days = 9;
  return (
    <div className="text-[13px]">
      <p className="text-[12px] text-[#5f656c]">Okul devamsızlığı</p>
      <p className="font-semibold">Can Ö., 10-B</p>
      <div className="mt-5 flex gap-1" aria-hidden>
        {Array.from({ length: 10 }, (_, i) => (
          <Mark
            key={i}
            v={i < days ? "1" : "0"}
            delay={0.1 + i * 0.08}
            reduce={reduce}
          />
        ))}
      </div>
      <p className="num mt-2 flex justify-between text-[11px] text-[#5f656c]">
        <span>0</span>
        <span className="text-[#a03d62]">sınır 10</span>
      </p>
      <motion.p
        initial={reduce ? false : { opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ delay: reduce ? 0 : 1 }}
        className="mt-4 border-l-2 border-[#a03d62] pl-3 text-[#a03d62]"
      >
        Özürsüz 9 gün. Bir gün daha gelmezse sınırı aşar.
      </motion.p>
      <p className="mt-4 text-[12px] text-[#5f656c]">Toplam 17 / 30 gün</p>
    </div>
  );
}

function MiniScreen({
  unit,
  reduce,
}: {
  unit: string;
  reduce: boolean | null;
}) {
  if (unit === "ortaokul") return <Notice reduce={reduce} />;
  if (unit === "lise") return <AbsenceLimit reduce={reduce} />;
  if (unit === "acik")
    return (
      <MarkTable
        reduce={reduce}
        sub="Hazırlık, son dönem denemesi"
        title="Kim hangi derse hazır"
        cols={["Mat", "Biy", "Tar", "Edb"]}
        rows={[
          ["Bilal", "11h1"],
          ["Burak", "h01h"],
          ["Murat", "1h11"],
          ["Kaan", "0h1h"],
        ]}
        legend={["hazır", "sınırda", "hazır değil"]}
      />
    );
  return (
    <MarkTable
      reduce={reduce}
      sub="Ezber çizelgesi, Seviye-2"
      title="Bu haftanın parçaları"
      cols={["1", "2", "3", "4", "5"]}
      rows={[
        ["Yusuf", "111h1"],
        ["Ömer", "11h00"],
        ["Hasan", "11111"],
        ["Ali", "1h1h0"],
      ]}
      legend={["verdi", "eksik", "veremedi"]}
    />
  );
}

export default function UnitWeek() {
  const [key, setKey] = useState(UNITS[0].key);
  const unit = UNITS.find((u) => u.key === key) ?? UNITS[0];
  const name = useId();
  const reduce = useReducedMotion();
  return (
    <div className="grid items-start gap-10 md:grid-cols-[minmax(0,1fr)_17rem] lg:gap-16">
      <div>
        <fieldset>
          <legend className="sr-only">Birim türü</legend>
          <div className="flex flex-wrap gap-x-6 gap-y-3">
            {UNITS.map((u) => (
              <label
                key={u.key}
                className="group flex cursor-pointer items-center gap-2.5 text-[17px]"
              >
                <input
                  type="radio"
                  name={name}
                  value={u.key}
                  checked={u.key === key}
                  onChange={() => setKey(u.key)}
                  className="peer sr-only"
                />
                <span
                  aria-hidden
                  className="relative grid size-[22px] place-items-center rounded-full border-[1.5px] border-ink/70 transition-colors group-hover:border-ink peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-ink"
                >
                  {u.key === key && (
                    <span className="sheet-mark absolute inset-[2.5px] rounded-full bg-graphite" />
                  )}
                </span>
                <span
                  className={
                    u.key === key
                      ? "font-semibold"
                      : "text-lead group-hover:text-graphite"
                  }
                >
                  {u.label}
                </span>
              </label>
            ))}
          </div>
        </fieldset>
        <p className="mt-6 text-[15px] text-lead" aria-live="polite">
          {unit.who}
        </p>
        <ol
          key={unit.key}
          className="mt-3 divide-y divide-rule border-y border-rule"
        >
          {unit.rows.map(([when, what]) => (
            <li
              key={when}
              className="grid gap-1 py-4 sm:grid-cols-[10rem_1fr] sm:gap-6"
            >
              <span className="font-display text-xl font-semibold [font-stretch:82%]">
                {when}
              </span>
              <span className="max-w-[68ch] text-[15px]">{what}</span>
            </li>
          ))}
        </ol>
      </div>
      <div
        aria-hidden
        className="paper mx-auto w-[17rem] rounded-xl bg-white p-5 text-[#262a2e] ring-1 ring-rule md:sticky md:top-6"
      >
        <AnimatePresence mode="wait" initial={false}>
          <motion.div
            key={unit.key}
            initial={reduce ? false : { opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={reduce ? undefined : { opacity: 0 }}
            transition={{ duration: 0.15 }}
            className="min-h-[15rem]"
          >
            <MiniScreen unit={unit.key} reduce={reduce} />
          </motion.div>
        </AnimatePresence>
      </div>
    </div>
  );
}
