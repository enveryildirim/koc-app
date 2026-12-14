/**
 * Kimlikle ilgili yayın ayarları. Üretimde gizli anahtar zorunludur ve oturum çerezi varsayılan olarak yalnızca HTTPS ile gönderilir.
 * Değerler istek anında okunur (derleme anında gömülmez).
 */
const isProd = () => process.env.NODE_ENV === "production";

export const AUTH_SECRET_MIN = 32;

/** Örnek dosyalarda ve belgelerde geçen, herkesin bildiği değerler: üretimde kabul edilmez (imza anahtarı tahmin edilebilir olur). */
const KNOWN_SECRETS = ["degistirin-uzun-rastgele-bir-deger", "dev-secret", "changeme", "secret"];

/** Üretimde AUTH_SECRET eksik ya da kısaysa hata metni; sorun yoksa null. Sunucu açılışında denetlenir (instrumentation). */
export function authConfigError(): string | null {
  if (!isProd()) return null;
  const s = process.env.AUTH_SECRET ?? "";
  if (!s) return "AUTH_SECRET tanımlı değil. Üretmek için: openssl rand -base64 48";
  if (KNOWN_SECRETS.includes(s.trim().toLowerCase())) return "AUTH_SECRET örnek değerde bırakılmış. Üretmek için: openssl rand -base64 48";
  if (s.length < AUTH_SECRET_MIN) return `AUTH_SECRET en az ${AUTH_SECRET_MIN} karakter olmalı (şu an ${s.length}).`;
  return null;
}

/** Oturum imzalama anahtarı. Üretimde ayar hatalıysa fırlatır; geliştirmede tanımlı değilse "dev-secret". */
export function authSecret(): Uint8Array {
  const err = authConfigError();
  if (err) throw new Error(err);
  return new TextEncoder().encode(process.env.AUTH_SECRET || "dev-secret");
}

/** Oturum çerezi yalnızca HTTPS ile gönderilsin mi. Üretimde evet; yerelde HTTP ile `next start` için COOKIE_SECURE=false. */
export const secureCookies = () => isProd() && process.env.COOKIE_SECURE !== "false";
