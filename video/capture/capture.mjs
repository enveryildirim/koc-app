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
 *   BASE_URL=http://localhost:3120 VIDEO_DATABASE_URL=file:/tmp/video.db ADMIN_EMAIL=… ADMIN_PASSWORD=… node capture/capture.mjs
 *   Tarayıcı: CHROME=<chromium yolu> verilmezse playwright-core'un indirdiği Chromium kullanılır
 *   (npx playwright-core install chromium).
 *
 * Çıktı: public/shots/<ad>.png ve public/shots/shots.json
 *   shots.json: { [ad]: { file, width, height, targets: { [anahtar]: { x, y, w, h } } } }
 *   width / height ve kutular CSS pikseli; görüntü deviceScaleFactor kadar büyüktür.
 */
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright-core";
import { BASE, card, collector, ok, ownerPage, PHONE, setupSampleInstitution } from "./lib.mjs";

/** Yoklamayı telefondan alan öğretmen (örnek kurum verisindeki adlardan). */
const TEACHER = "Selim Aksoy";

const OUT = join(dirname(fileURLToPath(import.meta.url)), "..", "public", "shots");
const { shot, finish } = await collector(OUT, "shots.json");

async function main() {

  // 1) Platform yöneticisi: hesap, örnek kurum, üyelik
  const sample = await setupSampleInstitution();

  const browser = await chromium.launch({ executablePath: process.env.CHROME || undefined });
  try {
    // 2) Kurum yöneticisi
    const page = await ownerPage(browser, sample.id);
    const go = (path) => page.goto(BASE + path);
    /** Sayfadaki n. görünür bağlantıya gider (tıklamak yerine: kopyası gizli listeler var). */
    const follow = async (prefix, n = 0) => go(await page.locator(`main a[href^='${prefix}']:visible`).nth(n).getAttribute("href"));

    // 3) Öğretmen (telefon): kişisel link → bugünün dersleri → yoklama → kaydet
    await go("/kurum/personel");
    const teacherHref = await page.locator("main a[href^='/kurum/ders-programi/ogretmen/']:visible", { hasText: TEACHER }).first().getAttribute("href");
    const { token } = await ok(await page.request.post(`${BASE}/api/org/teachers/${teacherHref.split("/").pop()}/link`), "Öğretmen linki");
    const phone = await browser.newContext(PHONE);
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

  await finish();
}

await main();
