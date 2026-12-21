import { createCipheriv, createDecipheriv, createHash, hkdfSync, randomBytes } from "node:crypto";

/*
 * Girişsiz bağlantıların anahtarları (öğretmen/mesul giriş bağlantısı, veli bağlantısı, çözüm QR'ı) veritabanında düz
 * metin durmaz. Her anahtar için iki değer saklanır:
 * - özet (`tokenHash`, SHA-256): gelen bağlantı bununla bulunur; özetten anahtar geri çıkarılamaz;
 * - şifreli kopya (`sealToken`, AES-256-GCM): panel bağlantıyı yeniden gösterebilsin, kitapçık aynı QR'ı basabilsin diye.
 * Şifre anahtarı AUTH_SECRET'tan türetilir: veritabanı ya da yedeği tek başına sızarsa bağlantılar çıkarılamaz.
 * AUTH_SECRET değişirse bağlantılar çalışmaya devam eder (özet anahtarsız), yalnız panel onları gösteremez; yenilenmeleri gerekir.
 */

const VERSION = "v1.";

/** Amaç → anahtar. Her amaç (bağlantı anahtarları, AÖL giriş bilgisi) AUTH_SECRET'tan ayrı bir anahtar türetir. */
export type SealPurpose = "link-token-seal" | "aol-login-seal";
const cachedKeys = new Map<SealPurpose, { secret: string; key: Buffer }>();

function key(purpose: SealPurpose = "link-token-seal") {
  const secret = process.env.AUTH_SECRET || "dev-secret";
  const cached = cachedKeys.get(purpose);
  if (cached?.secret === secret) return cached.key;
  const derived = Buffer.from(hkdfSync("sha256", secret, "derstakip", purpose, 32));
  cachedKeys.set(purpose, { secret, key: derived });
  return derived;
}

/** Yeni rastgele anahtar (URL'de kullanılır). */
export const newSecretToken = (bytes = 18) => randomBytes(bytes).toString("base64url");

/** Aramada kullanılan özet. */
export const tokenHash = (token: string) => createHash("sha256").update(token).digest("base64url");

/** Panelde yeniden göstermek için şifreli kopya. */
export function sealToken(token: string, purpose?: SealPurpose) {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key(purpose), iv);
  const body = Buffer.concat([cipher.update(token, "utf8"), cipher.final()]);
  return VERSION + Buffer.concat([iv, cipher.getAuthTag(), body]).toString("base64url");
}

/** Şifreli kopyayı açar; açılamıyorsa (anahtar değişmiş, bozuk değer) null. */
export function openToken(sealed: string | null | undefined, purpose?: SealPurpose) {
  if (!sealed?.startsWith(VERSION)) return null;
  try {
    const raw = Buffer.from(sealed.slice(VERSION.length), "base64url");
    const decipher = createDecipheriv("aes-256-gcm", key(purpose), raw.subarray(0, 12));
    decipher.setAuthTag(raw.subarray(12, 28));
    return Buffer.concat([decipher.update(raw.subarray(28)), decipher.final()]).toString("utf8");
  } catch {
    return null;
  }
}

/** Yeni anahtar ve saklanacak iki değeri. */
export function issueSecretToken(bytes?: number) {
  const token = newSecretToken(bytes);
  return { token, hash: tokenHash(token), sealed: sealToken(token) };
}

const DAY = 24 * 60 * 60_000;

/** Son kullanımdan bu yana `days` gün geçmediyse geçerli. */
export function usedWithin(last: Date | null | undefined, days: number, now = Date.now()) {
  return !!last && now - last.getTime() < days * DAY;
}
