/**
 * Tanıtım videosu için ekran görüntüleri.
 *
 * Açılış sayfasının hikâyesini izler. Demo seed'inin (npx prisma db seed) kurduğu "Örnek Kurum"da gezer: Örnek Lise'de
 * Özet, soru havuzu, havuzdan hazırlanmış sınavın kitapçığı ve sonuçları, haftalık takip, öğrenci kartı; Örnek Ortaokul'da
 * deneme analizi (cevap benzerliği, konu analizi); birim türlerinin kendi ekranı (Ortaokul yoklama, Lise okul devamsızlığı,
 * Açık lise hazırlık); telefonda ödev işaretleme ve veli karnesi.
 * Her ekranın görüntüsünü ve videoda imlecin gideceği / yakınlaşılacak öğelerin kutularını kaydeder.
 *
 * DİKKAT: Veli bağlantısı oluşturur, bir ödevi işaretler (veriyi değiştirir). Yalnızca demo seed'i çalıştırılmış bir test veritabanı kopyasıyla
 * çalıştırın; sizin veritabanınızla değil.
 *
 * Kullanım (video/ klasöründen):
 *   BASE_URL=http://localhost:3121 VIDEO_DATABASE_URL=postgresql://derstakip:derstakip@localhost:5432/derstakip_test npm run capture
 *   DEMO_EMAIL / DEMO_PASSWORD verilmezse seed'in demo hesabı kullanılır.
 *   Tarayıcı: CHROME=<chromium yolu> verilmezse playwright-core'un indirdiği Chromium kullanılır.
 *
 * Çıktı: public/shots/<ad>.png ve public/shots/shots.json
 *   shots.json: { [ad]: { file, width, height, targets: { [anahtar]: { x, y, w, h } } } }
 */
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright-core";
import { BASE, card, collector, DESKTOP, isLocalPostgresUrl, ok, PHONE } from "./lib.mjs";

const require = createRequire(new URL("../../package.json", import.meta.url));
const { PrismaClient } = require("@prisma/client");

const DEMO = { email: process.env.DEMO_EMAIL ?? "demo@derstakip.com", password: process.env.DEMO_PASSWORD ?? "demo1234" };
const GROUP = "Örnek Kurum";

const OUT = join(dirname(fileURLToPath(import.meta.url)), "..", "public", "shots");
const { shot, finish } = await collector(OUT, "shots.json");

/** Çekim yalnızca yerel sunucuda ve ayrı test veritabanıyla; birim kimlikleri veritabanından okunur. */
async function demoUnits() {
  const url = process.env.VIDEO_DATABASE_URL;
  if (!isLocalPostgresUrl(url) || !["localhost", "127.0.0.1", "[::1]"].includes(new URL(BASE).hostname)) {
    throw new Error("Çekim için yerel sunucu ve VIDEO_DATABASE_URL=postgresql://localhost/... biçiminde ayrı test veritabanı gerekli.");
  }
  const db = new PrismaClient({ datasourceUrl: url });
  try {
    const rows = await db.institution.findMany({ where: { group: { name: GROUP } }, select: { type: true, id: true } });
    const units = Object.fromEntries(rows.map((r) => [r.type, r.id]));
    for (const t of ["HIGH_SCHOOL", "MIDDLE_SCHOOL", "OPEN_HIGH_SCHOOL"]) {
      if (!units[t]) throw new Error(`${GROUP} içinde ${t} birimi yok. Önce test veritabanında npx prisma db seed.`);
    }
    return units;
  } finally {
    await db.$disconnect();
  }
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
    const login = async (p) => {
      await ok(await p.request.post(`${BASE}/api/auth/login`, { data: DEMO }), "Demo girişi");
      await ok(await p.request.post(`${BASE}/api/auth/institution`, { data: { institutionId: units.HIGH_SCHOOL } }), "Birim: HIGH_SCHOOL");
    };

    // 2) Soru havuzu
    await go("/kurum/soru-havuzu");
    const firstCard = card(main.getByText("Kazanım:", { exact: false }).first());
    await shot(page, "havuz", {
      tabs: main.getByText("Onay bekleyen", { exact: false }).first(),
      first: firstCard,
      outcome: main.getByText("Kazanım:", { exact: false }).first(),
      fromBank: main.getByRole("link", { name: "Havuzdan sınav" }).or(main.getByRole("button", { name: "Havuzdan sınav" })).first(),
      mcp: page.getByRole("link", { name: "Yapay zekâ bağlantısı" }).first(),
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
    // Veli bağlantısı önce kurulur: kartta "WhatsApp ile gönder" görünür, veli sahnesi aynı bağlantıyı açar
    const studentId = studentHref.split("/").pop();
    const links = await ok(await page.request.post(`${BASE}/api/org/parent-links`, { data: { action: "share", studentIds: [studentId] } }), "Veli linki");
    await go(studentHref);
    await shot(page, "ogrenci", {
      score: card(main.getByText("Başarı skoru", { exact: true })),
      parent: main.getByText("WhatsApp ile gönder", { exact: false }).first(),
    });

    // 5) Birim türleri
    await unit("MIDDLE_SCHOOL");
    // Deneme analizi: cevap benzerliği (ilk çift açılır) ve konu analizi
    await go("/kurum/denemeler");
    const lgsHref = await main.locator("a[href^='/kurum/denemeler/c']:visible", { hasText: "LGS Deneme 3" }).first().getAttribute("href");
    await go(`${lgsHref}?tab=similarity`);
    const firstPair = main.locator("details").first();
    await shot(page, "benzerlik", {
      note: main.getByText("tek başına kopyayı kanıtlamaz", { exact: false }),
      count: main.getByText("aynı yanlışı bulunan çift", { exact: false }),
      first: firstPair.locator("summary"),
      top: main.locator("details").nth(2),
    });
    await firstPair.locator("summary").click();
    await shot(page, "benzerlikAcik", {
      first: firstPair.locator("summary"),
      table: firstPair.locator("table"),
    }, { settle: 400 });
    await go(`${lgsHref}?tab=topics`);
    await shot(page, "konu", {
      first: main.locator("tbody tr").first(),
      fourth: main.locator("tbody tr").nth(3),
    });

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


    // 6) Telefonda ödev: tümü "Yaptı", bir öğrenci "Yapmadı"
    const phone = await browser.newContext(PHONE);
    const tp = await phone.newPage();
    await login(tp);
    await tp.goto(`${BASE}/kurum/odevler`);
    const hwHref = await tp.locator("main a[href^='/kurum/odevler/c']:visible", { hasText: "8-B Matematik" }).filter({ hasText: "Kareköklü" }).first().getAttribute("href");
    await tp.goto(BASE + hwHref);
    const tmain = tp.locator("main");
    // Sayaç rozetleri (Yaptı … Bekliyor); sayfa üst çubuğun altında kalacak kadar kaydırılır
    const done = tmain.getByText("Yaptı:", { exact: false }).first();
    const waiting = tmain.getByText("Bekliyor:", { exact: false }).first();
    const toTally = () => done.evaluate((el) => window.scrollTo(0, el.getBoundingClientRect().top + window.scrollY - 84));
    await toTally();
    const all = tmain.getByRole("button", { name: /Tümünü/ });
    await shot(tp, "odev", { done, waiting, all });
    await all.click();
    await tp.getByText("Toplu işlem kaydedildi", { exact: false }).waitFor();
    const missed = tmain.locator("tbody tr").nth(1).getByRole("button", { name: "Yapmadı", exact: true });
    await missed.click();
    await tp.waitForLoadState("networkidle");
    await toTally();
    await shot(tp, "odevIsaretli", { done, waiting, missed, row: tmain.locator("tbody tr").nth(1) });

    // 7) Veli (telefon): takipteki öğrencinin veli karnesi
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
