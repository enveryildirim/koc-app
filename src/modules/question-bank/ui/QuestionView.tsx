import { Fragment } from "react";
import { splitArabicRuns } from "@/shared/arabic";
import { BLANK_RE, EMPHASIS_RE, OPTION_LETTERS, textDir, type QuestionContent } from "../written";

/**
 * Yazılan sorunun görünümü: ekranda (havuz, önizleme, deneme kurma) ve kitapçıkta aynı düzen.
 * Hook kullanmaz; hem sunucu hem istemci bileşeninde kullanılabilir.
 * Yazı yönü satır satır harf çoğunluğuyla seçilir (textDir): Arapça satır sağdan sola, Türkçe satır soldan sağa akar.
 */
export default function QuestionView({
  type,
  content,
  imageSrc,
  answer,
  print = false,
  optical = false,
  compact = false,
  narrow = false,
  card = false,
  detailZoom,
  teacherPrint = false,
}: {
  type: string;
  content: QuestionContent;
  /** Görsel varsa adresi */
  imageSrc?: string | null;
  /** Verilirse doğru şık / D-Y vurgulanır (ekranda veya öğretmen nüshasında) */
  answer?: string;
  /** Kitapçık: açık uçluya cevap alanı bırakılır */
  print?: boolean;
  /** Optik formlu sınav: D/Y "A) Doğru B) Yanlış" olarak basılır */
  optical?: boolean;
  /** Küçük önizleme (deneme kurma ekranındaki kartlar) */
  compact?: boolean;
  /** Dar sütun (iki sütunlu kitapçık): şıklar daha erken ikili / alt alta dizilir, sözcük ortadan bölünmesin */
  narrow?: boolean;
  /** Ekrandaki dar kart (soru havuzu ızgarası, ~300 px): şıklar daha da erken ikili / alt alta dizilir, sözcük ortadan bölünmesin */
  card?: boolean;
  /** Ayrıntı panelinde önizlemenin büyütme yüzdesi. */
  detailZoom?: number;
  /** Siyah-beyaz baskıya uygun öğretmen nüshası: doğru şık daire/kutu içinde işaretlenir. */
  teacherPrint?: boolean;
}) {
  const options = content.options ?? [];
  const longest = Math.max(0, ...options.map((o) => o.length));
  const [wide, mid] = narrow ? [5, 16] : card ? [3, 12] : [14, 34];
  const cols = longest <= wide ? Math.min(options.length, 5) : longest <= mid ? 2 : 1;
  const mark = (letter: string) => !!answer && answer === letter;
  const tf: [string, string, string][] = optical ? [["A", "Doğru", "D"], ["B", "Yanlış", "Y"]] : [["", "Doğru", "D"], ["", "Yanlış", "Y"]];
  const image = imageSrc && (
    // eslint-disable-next-line @next/next/no-img-element -- kimlik doğrulamalı görsel
    <img
      src={imageSrc}
      alt=""
      loading={print ? "eager" : "lazy"}
      style={detailZoom !== undefined ? { width: `${detailZoom}%` } : undefined}
      className={`my-1.5 block h-auto bg-white ${detailZoom !== undefined ? "max-w-none" : `max-w-full ${compact ? "max-h-24" : print ? "max-h-[90mm]" : "max-h-64"}`}`}
    />
  );

  return (
    <div
      className={compact ? "text-[11.5px] leading-snug" : print ? "text-[1em] leading-[inherit]" : "text-[14px] leading-relaxed"}
      style={detailZoom !== undefined ? { fontSize: `${detailZoom / 100}rem` } : undefined}
    >
      {content.stem && (
        <div className="break-words whitespace-pre-wrap">
          {content.stem.split("\n").map((line, i) => (
            <p key={i} dir={textDir(line)} className={line ? "" : "h-[1em]"}>
              <Stem text={line} />
            </p>
          ))}
        </div>
      )}
      {detailZoom !== undefined && image ? <div className="overflow-x-auto">{image}</div> : image}
      {type === "MC" && options.length > 0 && (
        <ol className="mt-1 grid gap-x-4 gap-y-0.5" style={{ gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))` }}>
          {options.map((o, i) => {
            const l = OPTION_LETTERS[i];
            const hit = mark(l);
            return (
              <li key={i} className={`flex min-w-0 items-baseline gap-1 ${hit ? (teacherPrint ? "font-bold text-black" : "font-semibold text-emerald-800") : ""}`}>
                <b className={`shrink-0 ${hit && teacherPrint ? "inline-flex items-center justify-center rounded-full border-[1.5px] border-black px-1 leading-tight" : ""}`}>{l})</b>
                <span dir={textDir(o)} className={`min-w-0 break-words ${hit && teacherPrint ? "underline decoration-1 underline-offset-2" : ""}`}><Emphasis text={o} /></span>
              </li>
            );
          })}
        </ol>
      )}
      {type === "TF" && (
        <div className="mt-1 flex gap-6">
          {tf.map(([l, label, v]) => {
            const hit = mark(v);
            return (
              <span key={v} className={hit ? (teacherPrint ? "rounded border-[1.5px] border-black px-1.5 font-bold text-black" : "font-semibold text-emerald-800") : ""}>
                {l ? <b>{l})</b> : <span className="mr-1 inline-block w-6 text-center">(&nbsp;&nbsp;)</span>} {label}
              </span>
            );
          })}
        </div>
      )}
      {type === "OPEN" && print && !teacherPrint && <div aria-hidden="true" className="mt-1 h-[32mm]" />}
      {type === "OPEN" && teacherPrint && answer && (
        <div className="mt-1.5 rounded border border-black/70 px-2 py-1 text-[0.9em]">
          <b>Cevap:</b> <span dir="auto" className="whitespace-pre-wrap"><Emphasis text={answer} /></span>
        </div>
      )}
      {type === "BLANK" && teacherPrint && answer && (
        <div className="mt-1.5 rounded border border-black/70 px-2 py-1 text-[0.9em]">
          <b>Cevap:</b> <span dir="auto" className="whitespace-pre-wrap"><Emphasis text={answer} /></span>
        </div>
      )}
    </div>
  );
}

/** Kökteki boşluk işaretlerini (___, .....) yazılabilir çizgiye, **…** vurgusunu kalına çevirir. */
function Stem({ text }: { text: string }) {
  const parts = text.split(BLANK_RE);
  if (parts.length === 1) return <Emphasis text={text} />;
  return (
    <>
      {parts.map((p, i) => (
        <Fragment key={i}>
          <Emphasis text={p} />
          {i < parts.length - 1 && <span className="mx-0.5 inline-block w-[22mm] max-w-full translate-y-[2px] border-b border-current align-baseline" />}
        </Fragment>
      ))}
    </>
  );
}

/** **…** arasını kalın yazar (eşi olmayan yıldızlar olduğu gibi kalır); Arapça/Osmanlıca bölümleri otomatik sarar. */
export function Emphasis({ text }: { text: string }) {
  const parts = text.split(new RegExp(EMPHASIS_RE.source));
  if (parts.length === 1) return <ArabicAware text={text} />;
  // split yakalama grubuyla: çift indeksler düz, tek indeksler vurgulu
  return <>{parts.map((p, i) => (i % 2 ? <b key={i} className="font-bold"><ArabicAware text={p} /></b> : <ArabicAware key={i} text={p} />))}</>;
}

function ArabicAware({ text }: { text: string }) {
  const runs = splitArabicRuns(text);
  if (runs.length === 1 && !runs[0].arabic) return <>{text}</>;
  return (
    <>
      {runs.map((r, i) =>
        r.arabic ? (
          <span key={i} lang="ar" dir="rtl" className="arabic-run">{r.text}</span>
        ) : (
          <Fragment key={i}>{r.text}</Fragment>
        ),
      )}
    </>
  );
}

