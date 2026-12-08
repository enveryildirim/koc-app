/**
 * Tanıtım videosu için ekran görüntüleri.
 *
 * Çalışan bir DersTakip sunucusunda örnek kurum kurar, kurum yöneticisi, öğretmen (telefon) ve veli (telefon)
 * ekranlarını gezer; her ekranın görüntüsünü ve videoda imlecin gideceği / yakınlaşılacak öğelerin kutularını kaydeder.
 *
 * DİKKAT: Sunucudaki veriyi değiştirir (örnek kurum, hesap, yoklama). Yalnızca test veritabanıyla çalıştırın.
 * Her çalıştırma yeni bir örnek kurum açar; yönetici birden çok kuruma üye olursa menüde kurum seçici görünür.
 * Temiz görüntü için her seferinde taze bir test veritabanı kullanın.
 *
 * Kullanım (video/ klasöründen):
 *   BASE_URL=http://localhost:3120 ADMIN_EMAIL=… ADMIN_PASSWORD=… node capture/capture.mjs
 *   Tarayıcı: CHROME=<chromium yolu> verilmezse playwright-core'un indirdiği Chromium kullanılır
 *   (npx playwright-core install chromium).
 *
 * Çıktı: public/shots/<ad>.png ve public/shots/shots.json
 *   shots.json: { [ad]: { file, width, height, targets: { [anahtar]: { x, y, w, h } } } }
 *   width / height ve kutular CSS pikseli; görüntü deviceScaleFactor kadar büyüktür.
 */
import { cp, mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { chromium, request } from "playwright-core";

const BASE = process.env.BASE_URL ?? "http://localhost:3000";
const ADMIN = { email: process.env.ADMIN_EMAIL, password: process.env.ADMIN_PASSWORD };
if (!ADMIN.email || !ADMIN.password) throw new Error("ADMIN_EMAIL ve ADMIN_PASSWORD gerekli (platform yöneticisi).");

/** Videoda görünen uydurma kurum ve yönetici. */
const INSTITUTION = "Örnek Anadolu Lisesi";
/** Yoklamayı telefondan alan öğretmen (örnek kurum verisindeki adlardan). */
const TEACHER = "Selim Aksoy";
const OWNER = { name: "Zehra Okur", email: "mudur@ornek-kurum.local", password: "Tanitim-2026!" };

const OUT = join(dirname(fileURLToPath(import.meta.url)), "..", "public", "shots");
/**
 * Çekim sırasında görüntüler geçici klasöre yazılır, sonda OUT'a kopyalanır: geliştirme sunucusu proje klasörünü izler ve
 * dosya yazıldıkça açık sayfaları yeniden yükler (yönlendirme ve kayıt adımları yarıda kalır).
 */
const WORK = await mkdtemp(join(tmpdir(), "derstakip-shots-"));
const DESKTOP = { viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2 };
const PHONE = { viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true };

const shots = {};

async function ok(res, what) {
  if (!res.ok()) throw new Error(`${what}: ${res.status()} ${await res.text()}`);
  return res.status() === 204 ? null : res.json();
}

/** Görünür kutu (CSS piksel, görüntü alanına göre). */
async function box(locator, key) {
  const b = await locator.first().boundingBox({ timeout: 5000 }).catch(() => null);
  if (!b) throw new Error(`Hedef bulunamadı: ${key} (${locator})`);
  return { x: Math.round(b.x), y: Math.round(b.y), w: Math.round(b.width), h: Math.round(b.height) };
}

/** Metni içeren kart (gösterge kutusu, panel): en yakın çerçeveli ata. */
const card = (locator) => locator.locator("xpath=ancestor::*[contains(@class,'ring-1') or contains(concat(' ',@class,' '),' card ')][1]");

/** Sayfanın görüntüsünü alır; targets: { anahtar: locator }. */
async function shot(page, name, targets = {}) {
  await page.waitForLoadState("networkidle");
  await page.evaluate(() => document.fonts.ready);
  // Next.js geliştirme göstergesi ve imleç odağı görüntüye girmesin
  await page.addStyleTag({ content: "nextjs-portal{display:none!important} *:focus{outline:none!important}" });
  await page.mouse.move(0, 0);
  // Kaydetme göstergeleri ve sayfa geçiş çubuğu kaybolsun
  await page.waitForFunction(() => !document.body.innerText.includes("Kaydediliyor"));
  await page.waitForTimeout(1000);
  const boxes = {};
  for (const [k, loc] of Object.entries(targets)) boxes[k] = await box(loc, `${name}.${k}`);
  const file = `${name}.png`;
  await page.screenshot({ path: join(WORK, file) });
  const { width, height } = page.viewportSize();
  shots[name] = { file, width, height, targets: boxes };
  console.log("✓", name, Object.keys(boxes).join(", "));
}

async function main() {

  // 1) Platform yöneticisi: hesap, örnek kurum, üyelik
  const admin = await request.newContext({ baseURL: BASE });
  await ok(await admin.post("/api/auth/login", { data: ADMIN }), "Yönetici girişi");
  const acc = await admin.post("/api/admin/accounts", { data: OWNER });
  if (!acc.ok() && acc.status() !== 409) await ok(acc, "Hesap");
  const sample = await ok(await admin.post("/api/admin/sample-institutions", { data: { name: INSTITUTION, addMe: false }, timeout: 300_000 }), "Örnek kurum");
  await ok(await admin.post(`/api/admin/institutions/${sample.id}/members`, { data: { role: "OWNER", email: OWNER.email } }), "Üyelik");
  console.log("Örnek kurum:", sample);

  const browser = await chromium.launch({ executablePath: process.env.CHROME || undefined });
  try {
    // 2) Kurum yöneticisi
    const desk = await browser.newContext({ ...DESKTOP, locale: "tr-TR", timezoneId: "Europe/Istanbul" });
    const page = await desk.newPage();
    await ok(await page.request.post(`${BASE}/api/auth/login`, { data: { email: OWNER.email, password: OWNER.password } }), "Kurum girişi");
    await ok(await page.request.post(`${BASE}/api/auth/institution`, { data: { institutionId: sample.id } }), "Kurum seçimi");
    const go = (path) => page.goto(BASE + path);
    /** Sayfadaki n. görünür bağlantıya gider (tıklamak yerine: kopyası gizli listeler var). */
    const follow = async (prefix, n = 0) => go(await page.locator(`main a[href^='${prefix}']:visible`).nth(n).getAttribute("href"));

    // 3) Öğretmen (telefon): kişisel link → bugünün dersleri → yoklama → kaydet
    await go("/kurum/personel");
    const teacherHref = await page.locator("main a[href^='/kurum/ders-programi/ogretmen/']:visible", { hasText: TEACHER }).first().getAttribute("href");
    const { token } = await ok(await page.request.post(`${BASE}/api/org/teachers/${teacherHref.split("/").pop()}/link`), "Öğretmen linki");
    const phone = await browser.newContext({ ...PHONE, locale: "tr-TR", timezoneId: "Europe/Istanbul" });
    const tp = await phone.newPage();
    await tp.goto(`${BASE}/o/${token}`);
    // Örnek kurumda bugünün ilk iki dersinin yoklaması alınmıştır; üçüncüsü bekler.
    const pending = tp.locator("main a", { hasText: "Yoklama bekliyor" }).first();
    await shot(tp, "ogretmen-bugun", { lesson: pending });
    const time = (await pending.textContent()).match(/\d\d:\d\d/)[0];
    await pending.click();
    await tp.waitForURL(/\/ogretmen\/ders/);
    const rows = tp.locator("main ul button.flex-1");
    const save = tp.getByRole("button", { name: "Kaydet", exact: true });
    // Yoklama listesi ekranın üstüne gelsin (üstte işlenecek konular var)
    await tp.getByText("Gelmeyene dokunun").evaluate((e) => { e.closest("section").scrollIntoView({ block: "start" }); window.scrollBy(0, -(document.querySelector("header")?.offsetHeight ?? 0) - 12); });
    await shot(tp, "ogretmen-ders", { student: rows.nth(2), save });
    await rows.nth(2).click();
    await shot(tp, "ogretmen-ders-isaretli", { student: rows.nth(2), save });
    await save.click();
    await tp.waitForURL(/\/ogretmen(\?|$)/, { waitUntil: "commit" });
    const saved = tp.locator("main a", { hasText: time }).filter({ hasText: "gelmedi" });
    await saved.waitFor();
    await shot(tp, "ogretmen-kaydedildi", { lesson: saved });

    // 4) Kurum yöneticisi ekranları
    await go("/kurum");
    await shot(page, "ozet", {
      kpiFirst: card(page.locator("main").getByText("Öğrenci", { exact: true })),
      kpiLast: card(page.getByText("Son deneme ortalaması", { exact: true })),
      taken: page.getByText("yoklama alındı"),
      attention: page.getByRole("heading", { name: "Dikkat isteyenler" }),
      behind: page.getByText("Yıllık plana göre geride"),
      absent: page.getByText("En çok devamsızlık", { exact: false }),
    });

    // Ödev: henüz işaretlenmemiş bir ödev → hepsi yaptı, ikisi yapmadı, biri eksik
    await go("/kurum/odevler");
    await follow("/kurum/odevler/c", 3);
    const all = page.getByRole("button", { name: /Tümünü/ });
    const row = (i) => page.locator("main tbody tr").nth(i);
    await shot(page, "odev", { all, summary: page.getByText("Bekliyor:", { exact: false }) });
    await all.click();
    await page.waitForLoadState("networkidle");
    for (const [i, label] of [[1, "Yapmadı"], [4, "Eksik"], [9, "Yapmadı"]]) {
      await row(i).getByRole("button", { name: label, exact: true }).click();
      await page.waitForLoadState("networkidle");
    }
    const cell = (i, col) => row(i).locator("td").nth(col);
    await shot(page, "odev-isaretli", {
      summary: page.getByText("Yaptı:", { exact: false }),
      summaryEnd: page.getByText("Bekliyor:", { exact: false }),
      n1: cell(1, 1),
      d1: row(1).getByRole("button", { name: "Yapmadı", exact: true }),
      d4: row(4).getByRole("button", { name: "Eksik", exact: true }),
      d9: row(9).getByRole("button", { name: "Yapmadı", exact: true }),
    });

    await go("/kurum/denemeler");
    await follow("/kurum/denemeler/c");
    await shot(page, "deneme", {
      count: card(page.getByText("Katılım", { exact: true })),
      range: card(page.getByText("Net aralığı", { exact: true })),
      top: page.locator("main tbody tr").first(),
      third: page.locator("main tbody tr").nth(2),
    });

    await go("/kurum/takip");
    const candidates = await page.locator("main a[href^='/kurum/ogrenciler/']:visible", { hasText: /1[12]-A/ }).evaluateAll((as) => as.map((a) => a.getAttribute("href")));
    await shot(page, "takip", { first: page.locator("main a[href^='/kurum/ogrenciler/']:visible").first(), behind: card(page.getByText("Plana göre geride", { exact: true })) });

    // Öğrenci kartı: "Risk altında" olan bir 11–12. sınıf öğrencisi. Veli karnesinde deneme neti görünsün diye
    // en az iki denemeye girmiş olan tercih edilir (denemeler 38, 24 ve 10 gün önce; karne son 30 günü gösterir).
    let studentId = null;
    let fallback = null;
    for (const href of candidates) {
      await go(href);
      if (!(await page.getByText("Risk altında", { exact: true }).first().isVisible())) continue;
      fallback ??= href;
      const exams = Number((await card(page.locator("main").getByText("Girdiği deneme", { exact: true })).first().textContent()).match(/\d+/)?.[0] ?? 0);
      if (exams >= 2) {
        console.log(`Öğrenci kartı: ${exams} denemeye girmiş, risk altında`);
        studentId = href.split("/").pop();
        break;
      }
    }
    if (!studentId && fallback) {
      console.log("Uyarı: iki denemeye girmiş risk altında öğrenci yok; veli karnesinde deneme neti boş görünebilir.");
      await go(fallback);
      studentId = fallback.split("/").pop();
    }
    if (!studentId) throw new Error("Risk altında öğrenci bulunamadı (takip listesi, 11–12. sınıflar).");
    await shot(page, "ogrenci", { score: card(page.getByText("Başarı skoru", { exact: true })) });

    // 5) Veli (telefon)
    const links = await ok(await page.request.post(`${BASE}/api/org/parent-links`, { data: { action: "share", studentIds: [studentId] } }), "Veli linki");
    const vp = await phone.newPage();
    await vp.goto(`${BASE}/veli/${links.students[studentId].token}`);
    await shot(vp, "veli", {
      header: vp.getByText("Veli Bilgilendirme", { exact: false }),
      kpiFirst: vp.getByText("Son deneme neti", { exact: true }).locator(".."),
      kpiLast: vp.getByText("Ödev yapma", { exact: true }).locator(".."),
    });
  } finally {
    await browser.close();
  }

  await writeFile(join(WORK, "shots.json"), JSON.stringify(shots, null, 2) + "\n");
  await rm(OUT, { recursive: true, force: true });
  await mkdir(OUT, { recursive: true });
  await cp(WORK, OUT, { recursive: true });
  await rm(WORK, { recursive: true, force: true });
  console.log(`${Object.keys(shots).length} görüntü: ${OUT}`);
}

await main();
