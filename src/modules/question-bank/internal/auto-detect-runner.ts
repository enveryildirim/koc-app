import "server-only";
import { spawn } from "child_process";
import { mkdir, mkdtemp, readFile, rm, writeFile } from "fs/promises";
import { tmpdir } from "os";
import path from "path";
import { prisma } from "@/shared/db";
import { notFound } from "@/shared/errors";
import { getFile, STORAGE_ROOT } from "@/shared/storage";
import { parseAutoDetect, type AutoDetectStatus } from "../auto-detect";

/**
 * Soru bulucu: PDF kaynağı sunucuda `question-crop --json` ile işlenir (services/question-crop).
 * - Komut `QUESTION_CROP_CMD` ortam değişkenidir; yoksa özellik kapalıdır ve kesme ekranı tarayıcıdaki basit bulmayı kullanır.
 * - İşler sırayla çalışır (taranmış PDF dakikalar sürer, işlemciyi yorar); süre aşımı vardır.
 * - Sonuç STORAGE_ROOT/question-crop/<kaynak>.json dosyasındadır; sunucu yeniden başlarsa iş ilk sorguda yeniden başlar.
 * - Başarısız sonuç da saklanır (her sorguda yeniden denenmesin); öğretmen kesme ekranından yeniden denetir.
 */
const TIMEOUT_MS = 10 * 60 * 1000;
const MAX_OUTPUT = 20 * 1024 * 1024;
const DIR = path.join(STORAGE_ROOT, "question-crop");
const SAFE_ID = /^[A-Za-z0-9_-]{1,64}$/;

const command = () => process.env.QUESTION_CROP_CMD?.trim() || "";
const resultFile = (sourceId: string) => {
  if (!SAFE_ID.test(sourceId)) throw new Error("Geçersiz kaynak kimliği.");
  return path.join(DIR, `${sourceId}.json`);
};

const pending = new Set<string>();
let chain: Promise<void> = Promise.resolve();

type Stored = { ok: true; result: unknown } | { ok: false; error: string };

async function readStored(sourceId: string): Promise<Stored | null> {
  try {
    return JSON.parse(await readFile(resultFile(sourceId), "utf8")) as Stored;
  } catch {
    return null;
  }
}

function runCommand(pdf: string): Promise<string> {
  return new Promise((resolve, reject) => {
    const child = spawn(command(), ["--json", pdf], { stdio: ["ignore", "pipe", "pipe"] });
    // Parça sınırında bölünen çok baytlı harfler (ş, ğ, Arapça) bozulmasın
    child.stdout.setEncoding("utf8");
    child.stderr.setEncoding("utf8");
    let out = "";
    let err = "";
    const timer = setTimeout(() => child.kill("SIGKILL"), TIMEOUT_MS);
    child.stdout.on("data", (d: string) => {
      out += d;
      if (out.length > MAX_OUTPUT) child.kill("SIGKILL");
    });
    child.stderr.on("data", (d: string) => {
      err = (err + d).slice(-2000);
    });
    child.on("error", (e) => {
      clearTimeout(timer);
      reject(e);
    });
    child.on("close", (code, signal) => {
      clearTimeout(timer);
      if (code === 0) resolve(out);
      else reject(new Error(signal ? `süre aşımı ya da durduruldu (${signal})` : `çıkış kodu ${code}: ${err.trim().split("\n").pop() ?? ""}`));
    });
  });
}

async function detect(ownerId: string, sourceId: string, key: string) {
  let stored: Stored;
  const tmp = await mkdtemp(path.join(tmpdir(), "question-crop-"));
  try {
    const f = await getFile(ownerId, key);
    if (!f) throw new Error("PDF dosyası bulunamadı.");
    const pdf = path.join(tmp, "kaynak.pdf");
    await writeFile(pdf, f.data);
    const result = parseAutoDetect(JSON.parse(await runCommand(pdf)));
    stored = result ? { ok: true, result } : { ok: false, error: "Soru bulucunun çıktısı okunamadı." };
  } catch (e) {
    console.error(`[question-crop] ${sourceId}:`, e);
    stored = { ok: false, error: "Soru bulucu bu PDF'i işleyemedi." };
  } finally {
    await rm(tmp, { recursive: true, force: true }).catch(() => {});
  }
  await mkdir(DIR, { recursive: true });
  await writeFile(resultFile(sourceId), JSON.stringify(stored));
}

/** Kaynak için soru bulucuyu kuyruğa alır (zaten çalışıyorsa ya da sonucu varsa bir şey yapmaz). */
export function startAutoDetect(ownerId: string, sourceId: string, key: string) {
  if (!command() || pending.has(sourceId)) return;
  pending.add(sourceId);
  chain = chain
    .then(async () => {
      if (!(await readStored(sourceId))) await detect(ownerId, sourceId, key);
    })
    .catch((e) => console.error(`[question-crop] ${sourceId}:`, e))
    .finally(() => pending.delete(sourceId));
}

/** Kesme ekranı için durum; sonuç yoksa ve çalışmıyorsa işi başlatır. */
export async function autoDetectStatus(ownerId: string, sourceId: string): Promise<AutoDetectStatus> {
  const s = await prisma.questionSource.findFirst({ where: { id: sourceId, ownerId } });
  if (!s) throw notFound("Kaynak bulunamadı.");
  if (s.kind !== "PDF" || !command()) return { state: "off" };
  const stored = await readStored(sourceId);
  if (stored?.ok) {
    const result = parseAutoDetect(stored.result);
    if (result) return { state: "done", result };
  } else if (stored) return { state: "failed", error: stored.error };
  if (!pending.has(sourceId)) startAutoDetect(ownerId, sourceId, (JSON.parse(s.files) as string[])[0]);
  return { state: "running" };
}

/** Başarısız sonucu silip işi yeniden kuyruğa alır. Süren iş ve bulunmuş sonuç olduğu gibi kalır. */
export async function retryAutoDetect(ownerId: string, sourceId: string): Promise<AutoDetectStatus> {
  const status = await autoDetectStatus(ownerId, sourceId);
  if (status.state !== "failed") return status;
  await removeAutoDetect(sourceId);
  return autoDetectStatus(ownerId, sourceId);
}

/** Kaynak silinince sonucunu da siler. */
export async function removeAutoDetect(sourceId: string) {
  await rm(resultFile(sourceId), { force: true }).catch(() => {});
}
