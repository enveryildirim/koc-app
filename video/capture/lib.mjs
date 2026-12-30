/**
 * Çekim betiklerinin ortak parçaları (capture.mjs: tanıtım, howto.mjs: nasıl yapılır).
 *
 * Görüntüler önce geçici klasöre yazılır, sonda hedef klasöre kopyalanır: geliştirme sunucusu proje klasörünü izler ve
 * dosya yazıldıkça açık sayfaları yeniden yükler (yönlendirme ve kayıt adımları yarıda kalır).
 */
import { execFile } from "node:child_process";
import { cp, mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";
import { request } from "playwright-core";

export const BASE = process.env.BASE_URL ?? "http://localhost:3000";
/** Görüntülerde yerel adres yerine gösterilen adres (.example: belgeler için ayrılmış alan adı). */
const SHOWN_ORIGIN = "https://derstakip.example";
export const ADMIN = { email: process.env.ADMIN_EMAIL, password: process.env.ADMIN_PASSWORD };

export const DESKTOP = { viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2, locale: "tr-TR", timezoneId: "Europe/Istanbul" };
export const PHONE = { viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true, locale: "tr-TR", timezoneId: "Europe/Istanbul" };

/** Videoda görünen uydurma kurum ve yönetici. */
export const INSTITUTION = "Örnek Anadolu Lisesi";
export const OWNER = { name: "Zeki Okur", email: "mudur@ornek-kurum.local", password: "Tanitim-2026!" };

export async function ok(res, what) {
  if (!res.ok()) throw new Error(`${what}: ${res.status()} ${await res.text()}`);
  return res.status() === 204 ? null : res.json();
}

/** Görünür kutu (CSS piksel, görüntü alanına göre). */
export async function box(locator, key) {
  const b = await locator.first().boundingBox({ timeout: 5000 }).catch(() => null);
  if (!b) throw new Error(`Hedef bulunamadı: ${key} (${locator})`);
  return { x: Math.round(b.x), y: Math.round(b.y), w: Math.round(b.width), h: Math.round(b.height) };
}

/** Metni içeren kart (gösterge kutusu, panel): en yakın çerçeveli ata. */
export const card = (locator) => locator.locator("xpath=ancestor::*[contains(@class,'ring-1') or contains(concat(' ',@class,' '),' card ')][1]");

/**
 * Görüntü toplayıcı. shot(page, ad, { anahtar: locator }) görüntüyü ve hedef kutularını kaydeder;
 * finish() hepsini out klasörüne (eskisini silerek) <json> dosyasıyla birlikte yazar;
 * finish({ merge: true }) eskileri korur, yalnızca yeni alınanları ekler / değiştirir (bazı videolar yeniden çekilirken).
 */
export async function collector(out, json) {
  const work = await mkdtemp(join(tmpdir(), "derstakip-shots-"));
  const shots = {};
  async function shot(page, name, targets = {}, { settle = 1000 } = {}) {
    await page.waitForLoadState("networkidle");
    await page.evaluate(() => document.fonts.ready);
    // Next.js geliştirme göstergesi ve imleç odağı görüntüye girmesin
    await page.addStyleTag({ content: "nextjs-portal{display:none!important} *:focus{outline:none!important} *:focus-visible{outline:none!important}" });
    await page.mouse.move(0, 0);
    // Yerel sunucu adresi görüntüde yayındaki gibi görünsün (mesajlardaki bağlantılar)
    await page.evaluate((shown) => {
      const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
      for (let n = walker.nextNode(); n; n = walker.nextNode()) {
        if (n.nodeValue.includes(location.origin)) n.nodeValue = n.nodeValue.replaceAll(location.origin, shown);
      }
    }, SHOWN_ORIGIN);
    // Kaydetme göstergeleri ve sayfa geçiş çubuğu kaybolsun
    await page.waitForFunction(() => !document.body.innerText.includes("Kaydediliyor"));
    await page.waitForTimeout(settle);
    const boxes = {};
    for (const [k, loc] of Object.entries(targets)) boxes[k] = await box(loc, `${name}.${k}`);
    const file = `${name}.png`;
    await page.screenshot({ path: join(work, file) });
    const { width, height } = page.viewportSize();
    shots[name] = { file, width, height, targets: boxes };
    console.log("✓", name, Object.keys(boxes).join(", "));
  }
  async function finish({ merge = false } = {}) {
    const old = merge ? JSON.parse(await readFile(join(out, json), "utf8").catch(() => "{}")) : {};
    await writeFile(join(work, json), JSON.stringify({ ...old, ...shots }, null, 2) + "\n");
    if (!merge) await rm(out, { recursive: true, force: true });
    await mkdir(out, { recursive: true });
    await cp(work, out, { recursive: true });
    await rm(work, { recursive: true, force: true });
    console.log(`${Object.keys(shots).length} görüntü: ${out}`);
  }
  return { shot, finish, shots };
}

/**
 * Platform yöneticisi olarak örnek kurum ve kurum yöneticisi hesabı açar, yöneticiyi kuruma üye yapar.
 * Dönen: { id, name, … } (örnek kurum).
 */
export async function setupSampleInstitution() {
  const databaseUrl = checkTarget();
  const admin = await request.newContext({ baseURL: BASE });
  try {
    await ok(await admin.post("/api/auth/login", { data: ADMIN }), "Yönetici girişi");
    const acc = await admin.post("/api/admin/accounts", { data: OWNER });
    if (!acc.ok() && acc.status() !== 409) await ok(acc, "Hesap");
    // Her birim bir kurumun içinde ve bir türle açılır; çekim verisi okul ve etüt derslerini birlikte içerir (Örgün lise)
    const group = await ok(await admin.post("/api/admin/institution-groups", { data: { name: INSTITUTION } }), "Çekim kurumu");
    const unit = await ok(await admin.post(`/api/admin/institution-groups/${group.id}/institutions`, { data: { name: INSTITUTION, type: "HIGH_SCHOOL" } }), "Çekim birimi");
    const sample = { id: unit.id, name: INSTITUTION };
    await promisify(execFile)(process.execPath, ["--import", "tsx", "prisma/seed-video.ts", sample.id], {
      cwd: fileURLToPath(new URL("../../", import.meta.url)),
      env: { ...process.env, DATABASE_URL: databaseUrl, TSX_TSCONFIG_PATH: "tsconfig.mcp.json" },
      timeout: 300_000,
    });
    await ok(await admin.post(`/api/admin/institutions/${sample.id}/members`, { data: { role: "OWNER", email: OWNER.email } }), "Üyelik");
    console.log("Örnek kurum:", sample);
    return sample;
  } finally {
    await admin.dispose();
  }
}

/**
 * Tür videoları için ayrı kurum ve birim (Dahili ders, Açık lise, Ortaokul, Örgün lise okul paketi): her birimin kendi yöneticisi olur, böylece menüde birim
 * seçici görünmez. Veri prisma/seed-video-tur.ts ile yazılır. Dönen: { id, name, owner }.
 */
export const TYPED_UNITS = {
  INTERNAL_COURSES: { name: "Örnek Dahili Kurs", owner: { name: "Zeki Okur", email: "dahili@ornek-kurum.local", password: OWNER.password } },
  OPEN_HIGH_SCHOOL: { name: "Örnek Açık Lise", owner: { name: "Zeki Okur", email: "acik-lise@ornek-kurum.local", password: OWNER.password } },
  MIDDLE_SCHOOL: { name: "Örnek Ortaokul", owner: { name: "Zeki Okur", email: "ortaokul@ornek-kurum.local", password: OWNER.password } },
  // Örgün lise okul paketi (okul notları, devamsızlık); genel videolardaki örnek kurumdan ayrı, demo seed verisiyle
  HIGH_SCHOOL: { name: "Örnek Lise", owner: { name: "Zeki Okur", email: "lise@ornek-kurum.local", password: OWNER.password } },
};

export async function setupTypedUnit(type) {
  const def = TYPED_UNITS[type];
  if (!def) throw new Error(`Bilinmeyen birim türü: ${type}`);
  const databaseUrl = checkTarget();
  const admin = await request.newContext({ baseURL: BASE });
  try {
    await ok(await admin.post("/api/auth/login", { data: ADMIN }), "Yönetici girişi");
    const acc = await admin.post("/api/admin/accounts", { data: def.owner });
    if (!acc.ok() && acc.status() !== 409) await ok(acc, "Hesap");
    const group = await ok(await admin.post("/api/admin/institution-groups", { data: { name: def.name } }), "Çekim kurumu");
    const unit = await ok(await admin.post(`/api/admin/institution-groups/${group.id}/institutions`, { data: { name: def.name, type } }), "Çekim birimi");
    await promisify(execFile)(process.execPath, ["--import", "tsx", "prisma/seed-video-tur.ts", type, unit.id], {
      cwd: fileURLToPath(new URL("../../", import.meta.url)),
      env: { ...process.env, DATABASE_URL: databaseUrl, TSX_TSCONFIG_PATH: "tsconfig.mcp.json" },
      timeout: 300_000,
    });
    await ok(await admin.post(`/api/admin/institutions/${unit.id}/members`, { data: { role: "OWNER", email: def.owner.email } }), "Üyelik");
    console.log(`${def.name}:`, unit.id);
    return { id: unit.id, name: def.name, owner: def.owner };
  } finally {
    await admin.dispose();
  }
}

/** Verilen adres yerel PostgreSQL mi kontrol eder. */
export function isLocalPostgresUrl(url) {
  if (!url || (!url.startsWith("postgresql://") && !url.startsWith("postgres://"))) return false;
  try {
    return ["localhost", "127.0.0.1", "::1", "[::1]"].includes(new URL(url).hostname);
  } catch {
    return false;
  }
}

/** Çekim yalnızca yerel sunucuda ve ayrı test veritabanıyla yapılır; veritabanı adresini döndürür. */
function checkTarget() {
  if (!ADMIN.email || !ADMIN.password) throw new Error("ADMIN_EMAIL ve ADMIN_PASSWORD gerekli (platform yöneticisi).");
  const databaseUrl = process.env.VIDEO_DATABASE_URL;
  if (!isLocalPostgresUrl(databaseUrl) || !["localhost", "127.0.0.1", "[::1]"].includes(new URL(BASE).hostname)) {
    throw new Error("Çekim için yerel sunucu ve VIDEO_DATABASE_URL=postgresql://localhost/... biçiminde ayrı test veritabanı gerekli.");
  }
  return databaseUrl;
}

/** Kurum yöneticisi olarak giriş yapmış masaüstü sayfası (owner verilmezse örnek kurumun yöneticisi). */
export async function ownerPage(browser, institutionId, owner = OWNER) {
  const ctx = await browser.newContext(DESKTOP);
  const page = await ctx.newPage();
  await ok(await page.request.post(`${BASE}/api/auth/login`, { data: { email: owner.email, password: owner.password } }), "Kurum girişi");
  await ok(await page.request.post(`${BASE}/api/auth/institution`, { data: { institutionId } }), "Kurum seçimi");
  return page;
}
