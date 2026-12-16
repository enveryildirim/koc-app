/**
 * Tanıtım videosu için ekran görüntüleri.
 *
 * Demo seed'inin (npx prisma db seed) kurduğu "Örnek Kurum"un dört biriminde gezer: Örnek Lise'de Özet, soru havuzu,
 * havuzdan hazırlanmış sınavın kitapçığı ve sonuçları, haftalık takip, öğrenci kartı; ardından her birim türünün kendi
 * ekranı (Ortaokul yoklama, Lise okul devamsızlığı, Açık lise hazırlık, Dahili ezber çizelgesi) ve veli karnesi (telefon).
 * Her ekranın görüntüsünü ve videoda imlecin gideceği / yakınlaşılacak öğelerin kutularını kaydeder.
 *
 * DİKKAT: Veli bağlantısı oluşturur (veriyi değiştirir). Yalnızca demo seed'i çalıştırılmış bir test veritabanı kopyasıyla
 * çalıştırın; sizin veritabanınızla değil.
 *
 * Kullanım (video/ klasöründen):
 *   BASE_URL=http://localhost:3121 VIDEO_DATABASE_URL=file:/tmp/video.db npm run capture
 *   DEMO_EMAIL / DEMO_PASSWORD verilmezse seed'in demo hesabı kullanılır.
 *   Tarayıcı: CHROME=<chromium yolu> verilmezse playwright-core'un indirdiği Chromium kullanılır.
 *
 * Çıktı: public/shots/<ad>.png ve public/shots/shots.json
 *   shots.json: { [ad]: { file, width, height, targets: { [anahtar]: { x, y, w, h } } } }
 */
import { execFile } from "node:child_process";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";
import { chromium } from "playwright-core";
import { BASE, card, collector, DESKTOP, ok, PHONE } from "./lib.mjs";

const DEMO = { email: process.env.DEMO_EMAIL ?? "demo@derstakip.com", password: process.env.DEMO_PASSWORD ?? "demo1234" };
const GROUP = "Örnek Kurum";

const OUT = join(dirname(fileURLToPath(import.meta.url)), "..", "public", "shots");
const { shot, finish } = await collector(OUT, "shots.json");

/** Çekim yalnızca yerel sunucuda ve ayrı test veritabanıyla; birim kimlikleri veritabanından okunur. */
async function demoUnits() {
  const url = process.env.VIDEO_DATABASE_URL;
  if (!url?.startsWith("file:/") || !["localhost", "127.0.0.1", "[::1]"].includes(new URL(BASE).hostname)) {
    throw new Error("Çekim için yerel sunucu ve VIDEO_DATABASE_URL=file:/... biçiminde ayrı test veritabanı gerekli.");
  }
  const sql = `select i.type, i.id from Institution i join InstitutionGroup g on g.id = i.groupId where g.name = '${GROUP}';`;
  const { stdout } = await promisify(execFile)("sqlite3", [url.slice("file:".length), sql]);
  const units = Object.fromEntries(stdout.trim().split("\n").map((l) => l.split("|")));
  for (const t of ["HIGH_SCHOOL", "MIDDLE_SCHOOL", "OPEN_HIGH_SCHOOL", "INTERNAL_COURSES"]) {
    if (!units[t]) throw new Error(`${GROUP} içinde ${t} birimi yok. Önce test veritabanında npx prisma db seed.`);
  }
  return units;
}

async function main() {
  const units = await demoUnits();
  const browser = await chromium.launch({ executablePath: process.env.CHROME || undefined });
  try {
    const ctx = await browser.newContext(DESKTOP);
    const page = await ctx.newPage();
    await ok(await page.request.post(`${BASE}/api/auth/login`, { data: DEMO }), "Demo girişi");
    const unit = async (type) => ok(await page.request.post(`${BASE}/api/auth/institution`, { data: { institutionId: units[type] } }), `Birim: ${type}`);
    const go = (path) => page.goto(BASE + path);
    const main = page.locator("main");

    // 1) Örnek Lise: Özet
    await unit("HIGH_SCHOOL");
    await go("/kurum");
    await shot(page, "ozet", {
      kpiFirst: card(main.getByText("Öğrenci", { exact: true })),
      kpiLast: card(main.getByText("Son deneme ortalaması", { exact: true })),
      lessons: main.getByRole("heading", { name: "Bugünün dersleri" }),
      attention: main.getByRole("heading", { name: "Dikkat isteyenler" }),
      attentionList: main.getByText("Risk durumuna düşenler", { exact: false }),
      upcoming: main.getByRole("heading", { name: "Önümüzdeki 7 gün" }),
    });

    // 2) Soru havuzu
    await go("/kurum/soru-havuzu");
    const firstCard = card(main.getByText("Kazanım:", { exact: false }).first());
    await shot(page, "havuz", {
      tabs: main.getByText("Onay bekleyen", { exact: false }).first(),
      first: firstCard,
      outcome: main.getByText("Kazanım:", { exact: false }).first(),
      fromBank: main.getByRole("link", { name: "Havuzdan sınav" }).or(main.getByRole("button", { name: "Havuzdan sınav" })).first(),
    });

    // 3) Havuzdan hazırlanmış sınav: kitapçık ve sonuçlar
    await go("/kurum/denemeler");
    const examHref = await main.locator("a[href^='/kurum/denemeler/c']:visible", { hasText: "ortak tarama" }).first().getAttribute("href");
    await go(`${examHref}/kitapcik`);
    await shot(page, "kitapcik", {
      sheet: main.getByText("Adı Soyadı", { exact: false }).first(),
      section: main.getByText("Matematik (5 soru)", { exact: false }),
      print: main.getByRole("button", { name: "Toplu yazdır" }).or(main.getByRole("link", { name: "Toplu yazdır" })).first(),
    });
    await go(examHref);
    await shot(page, "sonuc", {
      kpiFirst: card(main.getByText("Katılım", { exact: true })),
      kpiLast: card(main.getByText("Net aralığı", { exact: true })),
      top: main.locator("tbody tr").first(),
      third: main.locator("tbody tr").nth(2),
    });

    // 4) Haftalık takip ve öğrenci kartı (takip listesindeki ilk öğrenci)
    await go("/kurum/takip");
    const firstStudent = main.locator("a[href^='/kurum/ogrenciler/']:visible").first();
    const studentHref = await firstStudent.getAttribute("href");
    await shot(page, "takip", {
      first: firstStudent.locator("xpath=ancestor::li[1]"),
      missing: main.getByText("Girişi eksik", { exact: false }).first(),
      behind: main.getByText("Plana göre geride", { exact: false }).first(),
    });
    await go(studentHref);
    await shot(page, "ogrenci", {
      score: card(main.getByText("Başarı skoru", { exact: true })),
      parent: main.getByText("WhatsApp ile gönder", { exact: false }).first(),
    });
    const studentId = studentHref.split("/").pop();

    // 5) Birim türleri
    await unit("MIDDLE_SCHOOL");
    await go("/kurum/yoklama");
    await shot(page, "ortaokul", {
      notify: main.getByText("Gelmeyenler: veliye bildir", { exact: false }),
      send: main.getByText(/WhatsApp.tan gönder/).first(),
    });

    await unit("HIGH_SCHOOL");
    await go("/kurum/okul-devamsizligi");
    await shot(page, "lise", {
      near: main.locator("tr", { hasText: "Sınıra yaklaşıyor" }).first(),
      over: main.locator("tr", { hasText: "Sınırı aştı" }).first(),
    });

    await unit("OPEN_HIGH_SCHOOL");
    await go("/kurum/hazirlik");
    await shot(page, "acik", {
      countdown: main.getByText("gün kaldı", { exact: false }).first(),
      kpis: main.getByText("Hazır değil", { exact: false }).first(),
      first: main.locator("tbody tr").first(),
    });

    await unit("INTERNAL_COURSES");
    await go("/kurum/ezber");
    await shot(page, "dahili", {
      kpis: card(main.getByText("Ezberi geciken öğrenci", { exact: false })),
      first: main.locator("tbody tr").first(),
      table: main.locator("table").first(),
    });

    // 6) Veli (telefon): takipteki öğrencinin veli karnesi
    await unit("HIGH_SCHOOL");
    const links = await ok(await page.request.post(`${BASE}/api/org/parent-links`, { data: { action: "share", studentIds: [studentId] } }), "Veli linki");
    const phone = await browser.newContext(PHONE);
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
  await finish();
}

await main();
