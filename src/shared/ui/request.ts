/**
 * İstemci tarafında API istekleri için ortak yardımcı (istemci bileşenleri kullanır).
 *
 * - Gövde nesneyse JSON, `FormData` ise olduğu gibi gönderilir.
 * - Ağ hatası fırlatılmaz; `{ ok: false, error: "Sunucuya ulaşılamadı…" }` döner.
 * - Hata yanıtında sunucunun `error` iletisi kullanılır. `confirm: true` (409 + onay gerekiyor) ayrıca bildirilir:
 *   ekran onayı kendi biçiminde ister ve gövdeye `confirm: true` ekleyerek yeniden gönderir.
 */

export type RequestResult<T> =
  | { ok: true; status: number; data: T }
  | { ok: false; status: number; error: string; confirm: boolean; data: Record<string, unknown> };

export type Method = "GET" | "POST" | "PUT" | "PATCH" | "DELETE";

const NETWORK_ERROR = "Sunucuya ulaşılamadı. Bağlantınızı kontrol edip yeniden deneyin.";

export async function send<T = Record<string, unknown>>(url: string, method: Method = "POST", body?: unknown): Promise<RequestResult<T>> {
  const init: RequestInit = { method };
  if (body instanceof FormData) init.body = body;
  else if (body !== undefined) {
    init.body = JSON.stringify(body);
    init.headers = { "content-type": "application/json" };
  }
  let res: Response;
  try {
    res = await fetch(url, init);
  } catch {
    return { ok: false, status: 0, error: NETWORK_ERROR, confirm: false, data: {} };
  }
  const data = (await res.json().catch(() => ({}))) as Record<string, unknown>;
  if (res.ok) return { ok: true, status: res.status, data: data as T };
  const error = typeof data.error === "string" && data.error ? data.error : fallback(res.status);
  return { ok: false, status: res.status, error, confirm: data.confirm === true, data };
}

/** Sunucu ileti göndermediyse durum koduna göre genel ileti. */
function fallback(status: number) {
  if (status === 401) return "Oturumunuz kapanmış. Yeniden giriş yapın.";
  if (status === 403) return "Bu işlem için yetkiniz yok.";
  if (status === 404) return "Kayıt bulunamadı.";
  if (status === 413) return "Dosya çok büyük.";
  if (status >= 500) return "Sunucuda bir hata oluştu. Biraz sonra yeniden deneyin.";
  return "İşlem yapılamadı.";
}
