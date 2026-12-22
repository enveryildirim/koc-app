import { Worker } from "node:worker_threads";
// Worker bu paketi çalışma klasöründen yükler; buradaki içe aktarma, paketin yayın derlemesine (standalone) girmesini sağlar.
import "read-excel-file/node";
import { invalid, tooLarge } from "@/shared/errors";

const MAX_ROWS = 10_001; // başlık + 10.000 veri satırı
const MAX_COLUMNS = 256;
/** Okuma başına sınırlar: 10.000 satırlık bir liste bunların çok altında kalır. */
const LIMITS = { memoryMB: 768, timeoutMs: 15_000 };

/**
 * Worker'da çalışan kod. Metin olarak verilir: Next.js derlemesinin ayrı bir worker dosyası üretmesi gerekmez.
 * Boş sekme listesi: ilk sekme (serbest biçimli listeler).
 */
const READER = `
const { parentPort, workerData } = require("node:worker_threads");
for (const k of ["log", "warn", "error"]) console[k] = () => {}; // XML ayrıştırıcısı bozuk dosyada her hatayı yazar
const { default: readExcel, readSheetNames } = require("read-excel-file/node");
(async () => {
  const bytes = Buffer.from(workerData.bytes);
  const names = await readSheetNames(bytes);
  const sheet = workerData.sheets.length ? workerData.sheets.find((n) => names.includes(n)) : names[0];
  if (!sheet) return { missing: true };
  const rows = await readExcel(bytes, { sheet });
  if (rows.length > workerData.maxRows || rows.some((r) => r.length > workerData.maxColumns)) return { tooWide: true };
  return { rows };
})().then((r) => parentPort.postMessage(r), () => parentPort.postMessage({ unreadable: true }));
`;

type Rows = Awaited<ReturnType<typeof import("read-excel-file/node").default>>;
type Result = { rows?: Rows; missing?: true; tooWide?: true; unreadable?: true; exhausted?: true };

function runReader(bytes: Buffer, sheets: string[], limits: typeof LIMITS) {
  return new Promise<Result>((resolve) => {
    const worker = new Worker(READER, {
      eval: true,
      env: {}, // yüklenen dosyayı işleyen kod sunucunun sırlarını görmesin
      execArgv: [],
      workerData: { bytes, sheets, maxRows: MAX_ROWS, maxColumns: MAX_COLUMNS },
      resourceLimits: { maxOldGenerationSizeMb: limits.memoryMB },
    });
    const finish = (result: Result) => {
      clearTimeout(timer);
      resolve(result);
      void worker.terminate();
    };
    const timer = setTimeout(() => finish({ exhausted: true }), limits.timeoutMs);
    worker.once("message", finish);
    worker.once("error", (e: NodeJS.ErrnoException) => {
      if (e.code === "ERR_WORKER_OUT_OF_MEMORY") return finish({ exhausted: true });
      console.error("Excel okuyucusu çalışmadı:", e);
      finish({ unreadable: true });
    });
    worker.once("exit", () => finish({ unreadable: true }));
  });
}

/** Aynı anda tek dosya okunur: eşzamanlı yüklemeler bellek sınırını katlamasın. */
let queue: Promise<unknown> = Promise.resolve();

/**
 * Yüklenen Excel'in adı verilen ilk sekmesini satır satır okur (en çok 10.000 veri satırı, 256 sütun).
 *
 * Dosyaya güvenilmez: küçük bir dosya gigabaytlara açılabilir, dev bir alan bildirebilir ya da XML ayrıştırıcısını
 * dakikalarca meşgul edebilir. Bunları önceden yakalamaya çalışmak yerine okuma, bellek ve süre sınırı olan ayrı bir
 * iş parçacığında yapılır; sınır aşılırsa yalnız o parçacık kapanır, sunucu diğer isteklere yanıt vermeye devam eder.
 */
export async function readWorkbookSheet(bytes: Buffer, sheets: string[], missing: string, limits = LIMITS): Promise<Rows> {
  const turn = queue.then(() => runReader(bytes, sheets, limits));
  queue = turn.catch(() => {});
  const result = await turn;
  if (result.missing) throw invalid(missing);
  if (result.tooWide) throw tooLarge("Excel sekmesi en fazla 10.000 veri satırı ve 256 sütun içerebilir.");
  if (result.exhausted) throw tooLarge("Excel içeriği çok büyük ya da bozuk; yalnız gereken sekmeyi yeni bir dosyaya kopyalayıp deneyin.");
  if (!result.rows) throw invalid("Excel dosyası okunamadı. Geçerli bir .xlsx dosyası seçin.");
  return result.rows;
}
