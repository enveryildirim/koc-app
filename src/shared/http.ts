import "server-only";
import { NextResponse } from "next/server";
import { Prisma } from "@prisma/client";
import { ZodError } from "zod";
import { crossSiteWrite } from "./cross-site";
import { AppError, invalid, tooLarge, type AppErrorKind } from "./errors";

const STATUS: Record<AppErrorKind, number> = { unauthorized: 401, forbidden: 403, invalid: 400, not_found: 404, conflict: 409, too_many: 429, too_large: 413 };

/**
 * İstemci kaynaklı ama AppError olarak fırlatılmamış hatalar: bozuk JSON gövdesi, doğrudan `schema.parse` ile yakalanan
 * şema hatası (modüller normalde `shared/validation > parse` kullanır ve `invalid` fırlatır), benzersizlik çakışması (iki istek aynı anda),
 * silinmiş kayda yazma, Prisma'nın reddettiği değer (ör. geçersiz tarih). Bunlar 500 değil 4xx döner; geri kalan her şey
 * gerçek bir hatadır ve fırlatılır (Next.js genel 500 döner, ayrıntı istemciye gitmez).
 */
function clientError(e: unknown): { status: number; error: string } | null {
  if (e instanceof SyntaxError) return { status: 400, error: "İstek gövdesi okunamadı." };
  if (e instanceof ZodError) return { status: 400, error: e.issues[0]?.message ?? "Gönderilen veri geçersiz." };
  if (e instanceof Prisma.PrismaClientKnownRequestError) {
    if (e.code === "P2002") return { status: 409, error: "Bu kayıt zaten var." };
    if (e.code === "P2025") return { status: 404, error: "Bulunamadı." };
  }
  if (e instanceof Prisma.PrismaClientValidationError) {
    console.error("Geçersiz veri (PrismaClientValidationError):", e.message);
    return { status: 400, error: "Gönderilen veri geçersiz." };
  }
  return null;
}

/**
 * Route handler sarmalayıcı: handler'ın döndürdüğü değeri JSON'a, fırlattığı AppError'ı
 * { error } gövdeli uygun durum koduna çevirir. Response döndürülürse olduğu gibi geçer.
 * Başka siteden gelen değiştiren isteği handler'a (ve gövdeye) geçmeden reddeder; bkz. ./cross-site.
 */
export function api<Ctx = unknown>(handler: (req: Request, ctx: Ctx) => Promise<unknown>) {
  return async (req: Request, ctx: Ctx) => {
    if (crossSiteWrite(req)) return NextResponse.json({ error: "Bu istek başka bir siteden gönderilemez." }, { status: 403 });
    try {
      const out = await handler(req, ctx);
      return out instanceof Response ? out : NextResponse.json(out ?? { ok: true });
    } catch (e) {
      if (e instanceof AppError) return NextResponse.json({ ...e.data, error: e.message }, { status: STATUS[e.kind] });
      const c = clientError(e);
      if (c) return NextResponse.json({ error: c.error }, { status: c.status });
      throw e;
    }
  };
}

/** Oluşturma yanıtı: 201 + oluşan kayıt (en azından `id`). */
export const created = (body: unknown) => NextResponse.json(body, { status: 201 });

/**
 * Aynı sitedeki bir sayfaya 303 ile yönlendirir. Adres göreli verilir: tarayıcı, kullanıcının açtığı alan adında kalır.
 * `new URL(path, req.url)` kullanılmaz: container içinde isteğin adresi `http://0.0.0.0:3000` olur ve yönlendirme oraya gider.
 */
export const seeOther = (path: string) => new NextResponse(null, { status: 303, headers: { location: path } });

/** Next 15 dinamik route parametreleri için bağlam tipi. */
export type Params<P extends Record<string, string>> = { params: Promise<P> };

/**
 * Dosya yüklemesi (multipart) gövdesini okur. Boyut, gövde belleğe alınmadan **önce** Content-Length'ten denetlenir;
 * Node sunucusu gövdeyi bildirilen uzunlukta keser, bu yüzden başlık küçük gösterilerek sınır aşılamaz.
 * Uzunluğu bildirilmeyen (chunked) yükleme reddedilir; tarayıcılar FormData için her zaman bildirir.
 */
export async function readForm(req: Request, maxMB: number): Promise<FormData> {
  const length = Number(req.headers.get("content-length") ?? NaN);
  if (!Number.isFinite(length) || length <= 0) throw invalid("Yükleme boyutu bildirilmedi.");
  if (length > maxMB * 1024 * 1024) throw tooLarge(`Tek seferde en fazla ${maxMB} MB yüklenebilir; dosyaları birkaç parçada yükleyin.`);
  return req.formData().catch(() => {
    throw invalid("Geçersiz istek.");
  });
}

/**
 * Küçük JSON gövdesini (giriş, davet gibi) en çok `maxBytes` okuyarak ayrıştırır. Gövde akış hâlinde okunur ve sınır
 * aşılınca okuma kesilir: kimliği doğrulanmamış bir istek büyük gövdeyi belleğe aldıramasın. Bozuk JSON SyntaxError
 * fırlatır (`api` 400 döner).
 */
export async function readJson(req: Request, maxBytes = 16 * 1024): Promise<unknown> {
  const length = Number(req.headers.get("content-length") ?? NaN);
  if (Number.isFinite(length) && length > maxBytes) throw tooLarge("İstek gövdesi çok büyük.");
  const reader = req.body?.getReader();
  if (!reader) return JSON.parse("");
  const chunks: Uint8Array[] = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > maxBytes) {
      await reader.cancel().catch(() => {});
      throw tooLarge("İstek gövdesi çok büyük.");
    }
    chunks.push(value);
  }
  return JSON.parse(Buffer.concat(chunks).toString("utf8"));
}
