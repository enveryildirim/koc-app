/**
 * Nasıl yapılır videoları için ekran görüntüleri.
 *
 * Çalışan bir DersTakip sunucusunda örnek kurum kurar ve her işi gerçekten yapar (yoklama alır, ödev verir, deneme yükler…);
 * her adımın görüntüsünü ve videoda imlecin gideceği / yakınlaşılacak öğelerin kutularını kaydeder.
 *
 * DİKKAT: Sunucudaki veriyi değiştirir. Yalnızca taze bir test veritabanıyla çalıştırın (README).
 *
 * Kullanım (video/ klasöründen):
 *   BASE_URL=http://localhost:3120 VIDEO_DATABASE_URL=file:/tmp/video.db ADMIN_EMAIL=… ADMIN_PASSWORD=… node capture/howto.mjs [video-id …]
 *   video-id verilirse yalnızca o videoların görüntüleri yeniden alınır; ötekilerinki korunur.
 *   SAMPLE_ID=<kurum id>: yeni örnek kurum açmadan var olanı kullanır (yalnızca betiği geliştirirken).
 *
 * Çıktı: public/howto/<ad>.png ve public/howto/howto.json (biçim: capture.mjs ile aynı).
 */
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright-core";
import { BASE, card, collector, ok, ownerPage, PHONE, setupSampleInstitution, setupTypedUnit } from "./lib.mjs";

const HERE = dirname(fileURLToPath(import.meta.url));
const OUT = join(HERE, "..", "public", "howto");
const { shot, finish } = await collector(OUT, "howto.json");

/** Yoklamayı ve notu telefondan giren öğretmen (örnek kurum verisindeki adlardan). */
const TEACHER = "Selim Aksoy";

/** Öğretmenin kişisel bağlantısıyla açılmış telefon sayfası. */
async function teacherPhone(ctx, name) {
  const { page, browser } = ctx;
  await page.goto(`${BASE}/kurum/personel`);
  const href = await page.locator("main a[href^='/kurum/ders-programi/ogretmen/']:visible", { hasText: name }).first().getAttribute("href");
  const { token } = await ok(await page.request.post(`${BASE}/api/org/teachers/${href.split("/").pop()}/link`), "Öğretmen linki");
  const phone = await browser.newContext(PHONE);
  const tp = await phone.newPage();
  await tp.goto(`${BASE}/o/${token}`);
  return tp;
}

/** Videolar: id → çekim akışı. Sıra önemlidir (sonrakiler öncekilerin verisini kullanabilir). */
const FLOWS = {
  /** Öğretmen telefondan yoklama alır. */
  "yoklama-almak": async (ctx) => {
    const tp = await teacherPhone(ctx, TEACHER);
    const pending = tp.locator("main a", { hasText: "Yoklama bekliyor" }).first();
    await shot(tp, "yoklama-bugun", { lesson: pending });
    const time = (await pending.textContent()).match(/\d\d:\d\d/)[0];
    await pending.click();
    await tp.waitForURL(/\/ogretmen\/ders/);
    const rows = tp.locator("main ul button.flex-1");
    const save = tp.getByRole("button", { name: "Kaydet", exact: true });
    await tp.getByText("Gelmeyene dokunun").evaluate((e) => {
      e.closest("section").scrollIntoView({ block: "start" });
      window.scrollBy(0, -(document.querySelector("header")?.offsetHeight ?? 0) - 12);
    });
    await shot(tp, "yoklama-ders", { student: rows.nth(1), save });
    await rows.nth(1).click();
    await rows.nth(4).click();
    await shot(tp, "yoklama-isaretli", { a: rows.nth(1), b: rows.nth(4), save });
    await save.click();
    await tp.waitForURL(/\/ogretmen(\?|$)/, { waitUntil: "commit" });
    const saved = tp.locator("main a", { hasText: time }).filter({ hasText: "gelmedi" });
    await saved.waitFor();
    await shot(tp, "yoklama-kaydedildi", { lesson: saved });
    await tp.context().close();
  },

  /** Yönetici ödev verir, sonra teslimde işaretler. */
  "odev-vermek": async ({ page }) => {
    await page.goto(`${BASE}/kurum/odevler?new=1`);
    const form = page.locator("main form").filter({ has: page.getByRole("button", { name: "Ödevi ver" }) });
    const box = card(form);
    await shot(page, "odev-form", { card: box, cls: form.locator("select").nth(0) });
    await form.locator("select").nth(0).selectOption({ label: "10-A" });
    await form.locator("select").nth(1).selectOption("Matematik");
    await form.locator("input").first().fill("Fonksiyonlar – 30 soru");
    await form.locator("textarea").fill("Ders kitabı s. 45–52, tek sayılı sorular.");
    const submit = form.getByRole("button", { name: "Ödevi ver" });
    await shot(page, "odev-form-dolu", { card: box, fields: form.locator("input").first(), submit });
    await submit.click();
    const done = page.getByText("Ödev oluşturuldu ve", { exact: false });
    await done.waitFor();
    const row = page.locator("main tr", { hasText: "Fonksiyonlar – 30 soru" }).first();
    await shot(page, "odev-verildi", { done, row });

    await page.goto(BASE + (await row.locator("a").first().getAttribute("href")));
    const all = page.getByRole("button", { name: /Tümünü/ });
    await shot(page, "odev-detay", { all });
    await all.click();
    await page.getByText("Toplu işlem kaydedildi", { exact: false }).waitFor();
    const r = (i) => page.locator("main tbody tr").nth(i);
    await r(2).getByRole("button", { name: "Yapmadı", exact: true }).click();
    await page.waitForLoadState("networkidle");
    await r(6).getByRole("button", { name: "Eksik", exact: true }).click();
    await page.waitForLoadState("networkidle");
    await shot(page, "odev-isaretli", {
      a: r(2).getByRole("button", { name: "Yapmadı", exact: true }),
      b: r(6).getByRole("button", { name: "Eksik", exact: true }),
      summary: page.getByText("Yaptı:", { exact: false }).first(),
    });
  },

  /** Öğretmen telefondan sözlü notu girer. */
  "puan-girmek": async (ctx) => {
    const tp = await teacherPhone(ctx, TEACHER);
    await tp.goto(`${BASE}/ogretmen/degerlendirme`);
    const start = tp.locator("main a[href^='/ogretmen/degerlendirme/yeni']", { hasText: "9-A" }).first();
    await shot(tp, "puan-dersler", { start });
    await start.click();
    await tp.waitForURL(/degerlendirme\/yeni/);
    await tp.getByRole("button", { name: "Sözlü", exact: true }).click();
    await selectByText(tp.locator("#rubric"), "Bilgi sözlüsü");
    await tp.locator("#title").fill("1. dönem 1. sözlü");
    const submit = tp.getByRole("button", { name: "Başlat ve puan gir" });
    await shot(tp, "puan-form", { type: tp.getByRole("button", { name: "Sözlü", exact: true }), rubric: tp.locator("#rubric"), submit });
    await submit.click();
    await tp.waitForURL(/degerlendirme\/c/);
    const save = tp.getByRole("button", { name: /Kaydet ve sonraki/ });
    await save.waitFor();
    // Açık öğrencinin her kriteri: sondan bir önceki hızlı değer (tam puanın biraz altı)
    const fill = async (pick) => {
      const groups = tp.locator("main li div.space-y-3 > div").filter({ has: tp.locator("input[type=number]") });
      for (let i = 0; i < (await groups.count()); i++) {
        const buttons = groups.nth(i).locator("button");
        await buttons.nth((await buttons.count()) - pick).click();
      }
    };
    // İmlecin gideceği düğme: ilk kriterde fill(2) ile seçilecek değer
    const firstGroup = tp.locator("main li div.space-y-3 > div").filter({ has: tp.locator("input[type=number]") }).first().locator("button");
    await shot(tp, "puan-ogrenci", { first: firstGroup.nth((await firstGroup.count()) - 2), save });
    await fill(2);
    await shot(tp, "puan-dolu", { save });
    await save.click();
    // Kayıt bitip sıradaki öğrenci açılınca
    await tp.waitForFunction(() => /\b1\/\d+ girildi/.test(document.querySelector("main")?.innerText ?? ""));
    await fill(1);
    await tp.getByRole("button", { name: /Kaydet ve sonraki/ }).click();
    await tp.waitForFunction(() => /\b2\/\d+ girildi/.test(document.querySelector("main")?.innerText ?? ""));
    await shot(tp, "puan-kaydedildi", { a: tp.locator("main ul > li").nth(0).locator("button").first(), b: tp.locator("main ul > li").nth(1).locator("button").first(), count: tp.getByText("girildi", { exact: false }).first() });
    await tp.context().close();
  },
  /** Yönetici sınıf açar, öğrencileri Excel'den yükler. */
  "sinif-ogrenci-eklemek": async ({ page, browser }) => {
    await page.goto(`${BASE}/kurum/siniflar?new=1`);
    const drawer = page.getByRole("dialog", { name: "Yeni sınıf" });
    await drawer.locator("#cls-name").fill("9-B");
    // Düzey listede varsa seçim kutusu, hiç düzey yoksa yazı alanıdır
    const level = drawer.locator("#cls-level");
    if (await level.evaluate((el) => el.tagName === "SELECT")) await level.selectOption("9");
    else await level.fill("9");
    const save = drawer.getByRole("button", { name: "Kaydet", exact: true });
    await shot(page, "sinif-form", { name: drawer.locator("#cls-name"), level: drawer.locator("#cls-level"), save });
    await save.click();
    await drawer.waitFor({ state: "detached" });
    const row = page.locator("main tr", { hasText: "9-B" }).first();
    await row.waitFor();
    await shot(page, "sinif-eklendi", { row });

    // Dosyanın içeriği (çizim)
    const sheet = await browser.newPage({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2 });
    const rows = NEW_STUDENTS.map(([ad, soyad, veli]) => ["", ad, soyad, "9-B", veli]);
    await sheet.setContent(sheetHtml("ogrenciler-9B.xlsx", ["Numara", "Ad", "Soyad", "Sınıf", "Veli Adı"], rows));
    await shot(sheet, "ogrenci-excel", { header: sheet.locator("tr").nth(1) }, { settle: 200 });
    await sheet.close();

    await page.goto(`${BASE}/kurum/ogrenciler?upload=1`);
    const pick = page.locator("label", { hasText: "Excel / CSV seç" });
    await shot(page, "ogrenci-yukle", { pick, template: page.getByRole("button", { name: /Şablonu indir/ }) });
    const csv = "Numara;Ad;Soyad;Sınıf;Veli Adı\n" + rows.map((r) => r.join(";")).join("\n") + "\n";
    await pick.locator("input[type=file]").setInputFiles({ name: "ogrenciler-9B.csv", mimeType: "text/csv", buffer: Buffer.from("\ufeff" + csv, "utf8") });
    const upload = page.getByRole("button", { name: /öğrenciyi yükle/ });
    await upload.waitFor();
    await upload.scrollIntoViewIfNeeded();
    await shot(page, "ogrenci-onizleme", { title: page.getByText("2. Önizleme", { exact: false }), upload });
    await upload.click();
    const done = page.getByText("öğrenci eklendi", { exact: false });
    await done.waitFor();
    await done.scrollIntoViewIfNeeded();
    await shot(page, "ogrenci-yuklendi", { done });
    // Yeni sınıfın listesi: numaralar otomatik verildi
    const filter = page.getByRole("button", { name: "Filtrele", exact: true });
    await page.locator("main select[name=class]").selectOption({ label: "9-B" });
    await filter.click();
    await page.waitForURL(/class=/);
    const first = page.locator("main tbody tr", { hasText: "9-B" }).first();
    await first.waitFor();
    await shot(page, "ogrenci-liste", { first, last: page.locator("main tbody tr", { hasText: "9-B" }).last() });
  },
  /** Yönetici ders programına iki güne etüt ekler. */
  "ders-programi": async ({ page }) => {
    await page.goto(`${BASE}/kurum/ders-programi`);
    const chip = page.locator("main a[href*='class=']", { hasText: /^9-A/ }).first();
    await page.goto(BASE + (await chip.getAttribute("href")));
    const add = page.getByRole("button", { name: "Salı gününe ders saati ekle" });
    await shot(page, "program-sinif", { chip: page.locator("main a[href*='class=']", { hasText: /^9-A/ }).first(), add });
    await add.click();
    const modal = page.locator("div.card", { hasText: "Programa ders saati ekle" });
    const selects = modal.locator("select");
    await selects.nth(1).selectOption({ label: "Matematik" });
    await modal.locator("label[title='Perşembe']").click();
    await selects.nth(3).selectOption({ label: "Etüt" });
    await modal.locator("input[type=time]").nth(0).fill("14:00");
    await modal.locator("input[type=time]").nth(1).fill("15:20");
    await modal.locator("h2").click();
    const save = modal.getByRole("button", { name: /güne kaydet|^Kaydet$/ });
    await shot(page, "program-form", {
      course: selects.nth(1),
      days: modal.locator("fieldset"),
      times: modal.locator("input[type=time]").nth(1),
      start: modal.locator("input[type=time]").nth(0),
      save,
    });
    await save.click();
    await modal.waitFor({ state: "detached" });
    const added = page.locator("main button", { hasText: "14:00–15:20" });
    await added.first().waitFor();
    await added.first().scrollIntoViewIfNeeded();
    await page.evaluate(() => window.scrollBy(0, 160));
    await shot(page, "program-eklendi", { a: added.nth(0), b: added.nth(1) });
  },
  /** Yönetici öğretmen ekler, kişisel giriş bağlantısını oluşturup gönderir. */
  "ogretmen-eklemek": async ({ page }) => {
    await page.context().grantPermissions(["clipboard-read", "clipboard-write"], { origin: BASE });
    await page.goto(`${BASE}/kurum/personel?new=1`);
    const drawer = page.getByRole("dialog", { name: "Öğretmen ekle" });
    await drawer.locator("#p-name").fill("Nuri Aydın");
    await drawer.locator("#p-branch").fill("Kimya");
    await drawer.locator("#p-name").blur();
    const save = drawer.getByRole("button", { name: "Kaydet", exact: true });
    await shot(page, "ogretmen-form", { name: drawer.locator("#p-name"), branch: drawer.locator("#p-branch"), save });
    await save.click();
    await drawer.waitFor({ state: "detached" });
    const row = page.locator("main tr", { hasText: "Nuri Aydın" }).first();
    const create = row.getByRole("button", { name: "Link oluştur" });
    await create.waitFor();
    await shot(page, "ogretmen-eklendi", { row, create });
    await create.click();
    const copy = row.getByRole("button", { name: "Kopyala" });
    await copy.waitFor();
    await copy.click();
    await row.getByRole("button", { name: "Kopyalandı" }).waitFor();
    await shot(page, "ogretmen-link", { copy: row.getByRole("button", { name: "Kopyalandı" }), whatsapp: row.getByRole("button", { name: "WhatsApp" }), row }, { settle: 200 });
  },
  /** Yönetici deneme kaydeder, cevap anahtarını girer, optik okuyucu dosyasını yükler. */
  "deneme-sonucu-yuklemek": async ({ page }) => {
    const students = await classStudents(page, "11-A");
    await page.goto(`${BASE}/kurum/denemeler/yeni?yontem=hazir`);
    await page.locator("#sinav-adi").fill("TYT Deneme 4");
    await page.locator("#sinav-turu").selectOption({ label: "TYT" });
    await page.locator("select", { has: page.locator("option", { hasText: "Tek kitapçık" }) }).selectOption("1");
    await page.locator("#sinav-adi").click();
    const create = page.getByRole("button", { name: "Oluştur ve cevap anahtarını gir" });
    await shot(page, "deneme-form", { name: page.locator("#sinav-adi"), type: page.locator("#sinav-turu"), create });
    await create.click();
    await page.waitForURL(/tab=key/);

    // Cevap anahtarı: her bölüme rastgele harfler (aynı tohumla öğrenci cevapları da buna göre üretilir)
    const keyInputs = page.locator("main input.font-mono");
    await keyInputs.first().waitFor();
    const rand = seeded(7);
    const keys = [];
    for (let i = 0; i < (await keyInputs.count()); i++) {
      const n = Number(await keyInputs.nth(i).getAttribute("maxlength"));
      const k = Array.from({ length: n }, () => "ABCDE"[Math.floor(rand() * 5)]).join("");
      keys.push(k);
      await keyInputs.nth(i).fill(k);
    }
    await keyInputs.first().blur();
    await page.evaluate(() => window.scrollTo(0, 0));
    const save = page.getByRole("button", { name: "Kaydet", exact: true });
    await shot(page, "deneme-anahtar", { key: keyInputs.first(), section: card(keyInputs.first()) });
    await save.click();
    await page.getByText("Kaydedildi", { exact: false }).first().waitFor();

    // Okuyucu dosyası: ad 1–25, numara 26–31, kitapçık 32, cevaplar 33'ten
    const answers = keys.join("");
    const lines = students.map(({ no, name }, si) => {
      // Doğru oranı öğrenciye göre %30–75; kalanın bir kısmı boş, gerisi yanlış
      const skill = 0.3 + ((si * 37) % 46) / 100;
      const a = [...answers].map((c) => {
        const r = rand();
        if (r < skill) return c;
        if (r < skill + 0.12) return " ";
        return "ABCDE".replace(c, "")[Math.floor(rand() * 4)];
      }).join("");
      return name.toLocaleUpperCase("tr-TR").slice(0, 25).padEnd(25, " ") + no.padStart(6, "0") + " " + a;
    });
    await page.goto(page.url().replace(/\?.*$/, "?tab=txt"));
    const pick = page.locator("label", { hasText: "TXT / DAT dosyası seç" });
    await shot(page, "deneme-dosya", { pick, tab: page.getByRole("link", { name: "Okuyucu dosyası yükle" }) });
    await pick.locator("input[type=file]").setInputFiles({ name: "TYT-DENEME-4.txt", mimeType: "text/plain", buffer: Buffer.from(lines.join("\r\n") + "\r\n", "utf8") });
    const saveResults = page.getByRole("button", { name: /sonucu kaydet/ });
    await saveResults.waitFor();
    await saveResults.scrollIntoViewIfNeeded();
    await shot(page, "deneme-onizleme", { title: page.getByText("3. Önizleme", { exact: false }), save: saveResults });
    await saveResults.click();
    const done = page.getByText("sonuç kaydedildi", { exact: false });
    await done.waitFor();
    await done.scrollIntoViewIfNeeded();
    const list = page.getByRole("link", { name: "Sıralı listeyi gör" });
    await shot(page, "deneme-kaydedildi", { done, list });
    await list.click();
    await page.waitForURL(/tab=results/);
    await page.locator("main tbody tr").first().waitFor();
    await shot(page, "deneme-sonuclar", { top: page.locator("main tbody tr").first(), third: page.locator("main tbody tr").nth(2) });
  },
  /** Yönetici haftalık veli raporunu WhatsApp ile gönderir; veli telefonda açar. */
  "veli-raporu-gondermek": async ({ page, browser }) => {
    // Örnek kurumda veli telefonu yok: 12-A velilerine uydurma numara (aynı numaralı öğrenci güncellenir)
    const students = await classStudents(page, "12-A");
    const rows = students.map(({ no, name, parent }, i) => {
      const parts = name.split(" ");
      return { studentNo: no, firstName: parts.slice(0, -1).join(" "), lastName: parts.at(-1), className: "12-A", parentName: parent === "—" ? "" : parent, parentPhone: `0500 000 00 ${String(10 + i)}` };
    });
    await ok(await page.request.post(`${BASE}/api/org/students/import`, { data: { rows } }), "Veli telefonları");

    await page.goto(`${BASE}/kurum/veli-bulteni`);
    const chip = page.locator("main a[href*='class=']", { hasText: /^12-A/ }).first();
    await page.goto(BASE + (await chip.getAttribute("href")));
    // WhatsApp penceresi açılmasın; gönderilen adres saklansın
    await page.evaluate(() => { window.open = (url) => { window.__wa = String(url); return null; }; });
    const create = page.getByRole("button", { name: /karne bağlantısı oluştur/ });
    await shot(page, "veli-liste", { create, chip: page.locator("main a[href*='class=']", { hasText: /^12-A/ }).first() });
    await create.click();
    await page.getByText("Bağlantılar hazır", { exact: false }).waitFor();
    const next = page.getByRole("button", { name: /^Sıradaki: .*WhatsApp$/ });
    await next.waitFor();
    const firstCard = page.locator("main").getByText("Bekliyor", { exact: true }).first();
    await shot(page, "veli-hazir", { next, card: firstCard }, { settle: 300 });
    await page.evaluate(() => { window.open = (url) => { window.__wa = String(url); return null; }; });
    await next.click();
    await page.getByText("1 / ", { exact: false }).first().waitFor();
    await page.waitForLoadState("networkidle");
    const sentBadge = page.locator("main").getByText(/^WhatsApp · /).first();
    await sentBadge.waitFor();
    await shot(page, "veli-gonderildi", { count: page.getByText("gönderildi", { exact: false }).first(), badge: sentBadge, next: page.getByRole("button", { name: /^Sıradaki: / }) });

    // Velinin telefonu: mesajdaki karne bağlantısı
    const wa = await page.evaluate(() => window.__wa);
    const link = decodeURIComponent(new URL(wa).searchParams.get("text") ?? "").match(/https?:\/\/\S+\/veli\/\S+/)?.[0];
    if (!link) throw new Error(`Mesajda veli bağlantısı yok: ${wa}`);
    const phone = await browser.newContext(PHONE);
    const vp = await phone.newPage();
    await vp.goto(link.replace(/^https?:\/\/[^/]+/, BASE));
    await shot(vp, "veli-telefon", { header: vp.locator("main h1, main h2").first() });
    await phone.close();
  },
  /** Yönetici PDF'deki soruları kesip soru havuzuna ekler. */
  "pdf-den-soru": async ({ page, browser }) => {
    const maker = await browser.newPage();
    await maker.setContent(testHtml());
    const pdf = await maker.pdf({ format: "A4" });
    await maker.close();

    await page.goto(`${BASE}/kurum/soru-havuzu/kaynaklar`);
    const form = page.locator("main form", { has: page.getByRole("button", { name: "Yükle ve kesmeye başla" }) });
    await form.locator("input").first().fill("9. sınıf tarama testi");
    await form.locator("input[type=file]").setInputFiles({ name: "9-sinif-tarama-testi.pdf", mimeType: "application/pdf", buffer: pdf });
    const upload = form.getByRole("button", { name: "Yükle ve kesmeye başla" });
    await shot(page, "soru-yukle", { form, file: form.locator("input[type=file]"), upload });
    await upload.click();
    await page.waitForURL(/soru-havuzu\/kes\//);
    const add = page.getByRole("button", { name: /^Havuza ekle \([1-9]/ });
    await add.waitFor({ timeout: 60_000 });
    await page.waitForTimeout(1500);
    let found = Number((await add.textContent()).match(/\d+/)[0]);
    // Eksik bulunduysa (iki soru tek kutuda) bölme hassasiyetini artırıp yeniden bul
    const slider = page.getByRole("slider", { name: "Bölme hassasiyeti" });
    for (let level = 4; found < TEST.length && level <= 5; level++) {
      await slider.fill(String(level));
      await page.getByRole("button", { name: "Bu sayfada yeniden bul" }).click();
      await page.waitForTimeout(1500);
      found = Number((await add.textContent()).match(/\d+/)[0]);
      console.log(`  hassasiyet ${level}: ${found} soru`);
    }
    console.log(`  bulunan soru: ${found}`);
    if (found !== TEST.length) throw new Error(`${TEST.length} soru bekleniyordu, ${found} bulundu.`);
    const settings = card(page.getByText("Bu kaynaktaki sorular için", { exact: true }));
    await shot(page, "soru-bulundu", { add, page: page.locator("main canvas").first() });
    await settings.locator("input").nth(0).fill("Matematik");
    await settings.locator("input").nth(1).fill("Sayılar");
    await settings.locator("select").first().selectOption("9");
    for (let i = 0; i < Math.min(found, TEST.length); i++) {
      await page.getByRole("group", { name: `${i + 1}. soru cevabı` }).getByRole("button", { name: TEST[i][2], exact: true }).click();
    }
    await page.locator("main h2").first().click();
    await shot(page, "soru-bilgi", { settings, answers: page.getByRole("group", { name: "1. soru cevabı" }), last: page.getByRole("group", { name: `${Math.min(found, TEST.length)}. soru cevabı` }), add });
    await add.click();
    const done = page.getByText("soru havuza eklendi", { exact: false });
    await done.waitFor({ timeout: 15_000 }).catch(async (e) => {
      const msgs = await page.locator("main p.text-sm, main [role=alert], main .text-red-700").allInnerTexts();
      throw new Error(`Havuza eklenemedi: ${msgs.join(" | ")}`, { cause: e });
    });
    await shot(page, "soru-eklendi", { done });

    await page.goto(`${BASE}/kurum/soru-havuzu`);
    await page.locator("main").getByText("9. sınıf tarama testi", { exact: false }).first().waitFor().catch(() => {});
    await shot(page, "soru-havuz", {});
  },
  /** Yönetici havuzdaki sorularla sınav hazırlar; kitapçık yazdırmaya hazır gelir. */
  "havuzdan-sinav": async ({ page }) => {
    await page.goto(`${BASE}/kurum/denemeler/havuzdan`);
    const meta = card(page.getByText("Ne hazırlıyorsunuz?", { exact: true }));
    await meta.getByRole("button", { name: /^Sınav \/ deneme/ }).click();
    const forWhom = meta.locator("select").first();
    await selectByText(forWhom, "9-A · Matematik");
    await meta.locator("input").first().fill("9-A Matematik kısa sınav");
    await meta.locator("input").first().blur();
    await shot(page, "sinav-bilgi", { meta, forWhom, name: meta.locator("input").first() });
    const pool = page.locator("main button[title$='bölümüne ekle']");
    await pool.first().waitFor();
    const n = await pool.count();
    for (let i = 0; i < n; i++) {
      await pool.first().click();
      await page.waitForTimeout(150);
    }
    const create = page.getByRole("button", { name: /(Denemeyi|Çalışma kağıdını) oluştur/ });
    await create.scrollIntoViewIfNeeded();
    await shot(page, "sinav-secildi", { create, chosen: page.locator("main li.ring-2").first() });
    await create.click();
    await page.waitForURL(/\/kitapcik/, { timeout: 60_000 });
    const print = page.getByRole("button", { name: "Toplu yazdır" });
    await print.waitFor();
    await shot(page, "sinav-kitapcik", { print, views: page.getByText("Cevap anahtarı", { exact: true }).first() });
  },

  /** Yönetici müfredattan yıllık plan oluşturur, hafta çizelgesinde süreyi değiştirip kaydeder (örnek veride 12-A'nın Fizik planı yok). */
  "mufredattan-plan": async ({ page }) => {
    await page.goto(`${BASE}/kurum/mufredat?${new URLSearchParams({ subject: "Fizik", grade: "12" })}`);
    const set = page.locator("main a[href*='subject=Fizik']").first();
    const classRow = () => page.locator("main tr", { hasText: "12-A" }).first();
    const create = page.getByRole("button", { name: /Yıllık plan oluştur/ });
    await shot(page, "plan-mufredat", { set, classRow: classRow(), create });

    await create.click();
    const drawer = page.getByRole("dialog");
    const thisWeek = drawer.getByRole("button", { name: /bu haftayı/ });
    await thisWeek.click();
    const submit = drawer.getByRole("button", { name: "Planı oluştur" });
    await shot(page, "plan-olustur", { drawer, classes: drawer.locator("fieldset"), start: drawer.locator("input[type=date]"), submit }, { settle: 600 });
    await submit.click();
    await drawer.waitFor({ state: "hidden" });
    const track = classRow().getByRole("link", { name: /Konu takibi/ });
    await track.waitFor();
    await shot(page, "plan-olusturuldu", { classRow: classRow(), track });

    await track.click();
    await page.waitForURL(/\/kurum\/takvim\/plan\/[^/?]+$/);
    const edit = page.getByRole("link", { name: "Düzenle", exact: true });
    await shot(page, "plan-takip", { edit, table: page.locator("main table").first() });

    await edit.click();
    await page.waitForURL(/edit=1/);
    const grid = page.getByRole("list", { name: "Ders haftaları" });
    const plus = page.getByRole("button", { name: "Basit Harmonik Hareket: süreyi uzat" });
    const row = (topic) => grid.locator("[data-plan-row]", { hasText: topic }).first();
    await shot(page, "plan-cizelge", { grid, plus, row: row("Basit Harmonik Hareket"), next: row("Dalga Mekaniği") });
    await plus.click();
    const save = page.getByRole("button", { name: "Kaydet", exact: true });
    const holiday = grid.getByText("Tatil haftası").first();
    await holiday.waitFor();
    await shot(page, "plan-cizelge-uzun", { row: row("Basit Harmonik Hareket"), holiday, next: row("Dalga Mekaniği") });
    await save.scrollIntoViewIfNeeded();
    await shot(page, "plan-kaydet", { save });
    await save.click();
    await page.waitForURL((u) => !u.search.includes("edit"));
    await shot(page, "plan-kaydedildi", { table: page.locator("main table").first(), first: page.locator("main tbody tr").first() });
  },

  /* ---------------- Dahili ders birimi (UNITS: INTERNAL_COURSES) ---------------- */

  /** Yönetici gruba ezber parçası ekler, hocanın dinlediği öğrencileri çizelgede işaretler. */
  "ezber-takibi": async ({ page }) => {
    await page.goto(`${BASE}/kurum/ezber`);
    await page.getByRole("link", { name: "SEVİYE-2", exact: true }).click();
    await page.waitForURL(/class=/);
    const add = page.getByRole("button", { name: "+ Parça ekle" });
    const debt = page.locator("main td button.ring-red-500").first();
    await shot(page, "ezber-cizelge", { add, debt, table: page.locator("main table") });
    await add.click();
    const form = page.locator("main form").filter({ has: page.getByRole("button", { name: "Parçayı ekle" }) });
    await form.locator("#mem-subject").selectOption("Kur'ân-ı Kerîm");
    await form.locator("#mem-title").fill(PART);
    // Örnek verinin son parçası bir hafta sonra; yenisi ondan bir hafta sonra
    await form.locator("#mem-due").fill(new Date(Date.now() + 14 * 864e5).toISOString().slice(0, 10));
    await form.locator("#mem-title").blur();
    const submit = form.getByRole("button", { name: "Parçayı ekle" });
    await shot(page, "ezber-form", { form, title: form.locator("#mem-title"), due: form.locator("#mem-due"), submit });
    await submit.click();
    // Eklenince çizelge yeni sütunla yeniden kurulur (form kapanır)
    const cell = (i) => page.locator(`main td button[aria-label*="${PART}"]`).nth(i);
    await cell(0).waitFor();
    const head = page.locator("main th", { hasText: PART });
    await shot(page, "ezber-eklendi", { head, column: cell(0), kpi: page.getByText("Parça", { exact: true }).first() });
    // Hoca dinledikçe: verdi, verdi, eksik (iki tık), veremedi (üç tık)
    for (const [i, clicks] of [[0, 1], [1, 1], [2, 2], [3, 1], [4, 3]]) {
      for (let k = 0; k < clicks; k++) {
        await cell(i).click();
        await page.waitForLoadState("networkidle");
        await page.waitForFunction((sel) => !document.querySelector(sel)?.disabled, `main td button[aria-label*="${PART}"]`);
      }
    }
    await shot(page, "ezber-isaretli", { head, a: cell(0), c: cell(2), e: cell(4), legend: page.getByText("✓ verdi", { exact: false }) });
  },

  /** Yönetici devre karnesinde adab notunu ve hoca görüşünü yazar, öğrencinin karnesini açar. */
  "devre-karnesi": async ({ page }) => {
    await page.goto(`${BASE}/kurum/devre-karnesi`);
    await page.getByRole("link", { name: "SEVİYE-1", exact: true }).click();
    await page.waitForURL(/class=/);
    // Görüşü yazılmamış ilk öğrenci (örnek veride bir kısmına yazılmış)
    const rows = page.locator("main tbody tr");
    const empty = await rows.evaluateAll((trs) => trs.findIndex((tr) => !tr.querySelector("textarea")?.value));
    const row = rows.nth(empty);
    const name = (await row.locator("td a").first().textContent()).trim();
    const conduct = row.getByRole("combobox", { name: `${name} adab notu` });
    const comment = row.getByRole("textbox", { name: `${name} hoca görüşü` });
    await shot(page, "karne-liste", { table: page.locator("main table"), row, conduct, comment, print: page.getByRole("link", { name: "Karneleri yazdır" }) });
    await conduct.selectOption("VERY_GOOD");
    await row.getByText("kaydedildi ✓", { exact: false }).waitFor();
    await comment.fill("Ezberlerini zamanında veriyor. Tecvid kurallarında biraz daha tekrar yapmalı.");
    await page.locator("main h1").first().click();
    await page.waitForLoadState("networkidle");
    await row.getByText("kaydedildi ✓", { exact: false }).waitFor();
    await shot(page, "karne-yazildi", { row, conduct, comment, saved: row.getByText("kaydedildi ✓", { exact: false }), link: row.locator("td a").first() });
    await row.locator("td a").first().click();
    await page.waitForURL(/view=yazdir/);
    const print = page.getByRole("button", { name: "Yazdır" });
    await print.waitFor();
    await shot(page, "karne-onizleme", { print, card: page.locator("main .break-after-page").first(), comment: page.getByText("Tecvid kurallarında", { exact: false }).first() });
  },

  /** Etüt mesulü sistemin geçer / kalır önerilerini onaylar, gerekirse birini değiştirir. */
  "seviye-gecisi": async ({ page }) => {
    await page.goto(`${BASE}/kurum/seviye-gecisi`);
    await page.getByRole("link", { name: "SEVİYE-1", exact: true }).click();
    await page.waitForURL(/class=/);
    const approve = page.getByRole("button", { name: /^Önerileri onayla \([1-9]/ });
    await approve.waitFor();
    const rows = page.locator("main tbody tr");
    // Kalır önerisi olan satır (yoksa son satır): videoda kararı değiştirilen öğrenci
    const repeat = rows.filter({ has: page.locator(".badge", { hasText: "Kalır" }) });
    const target = (await repeat.count()) ? repeat.first() : rows.last();
    const reason = target.locator("td").nth(4);
    await shot(page, "seviye-liste", { approve, table: page.locator("main table"), target, reason, kpi: page.getByText("Geçer önerisi", { exact: true }) });
    await approve.click();
    await page.getByRole("button", { name: "Önerileri onayla (0)" }).waitFor();
    await page.waitForLoadState("networkidle");
    const decided = card(page.getByText("Karar verilen", { exact: true }));
    const select = target.getByRole("combobox");
    await shot(page, "seviye-onaylandi", { decided, select, table: page.locator("main table") });
    const current = await select.inputValue();
    await select.selectOption(current === "REPEAT" ? "PASS" : "REPEAT");
    await page.waitForLoadState("networkidle");
    await target.locator("select.ring-amber-400").waitFor();
    await shot(page, "seviye-degisti", { select, target, note: page.getByText("Sarı çerçeve", { exact: false }) });
  },

  /* ---------------- Açık lise birimi (UNITS: OPEN_HIGH_SCHOOL) ---------------- */

  /** Yönetici öğrencilerin kendi dönem derslerinden kişisel kitapçıklı deneme hazırlar. */
  "donem-denemesi": async ({ page }) => {
    await page.goto(`${BASE}/kurum/denemeler/kisisel`);
    const meta = page.locator("main fieldset").first();
    const name = meta.getByLabel("Deneme adı");
    await name.fill("1. dönem genel tekrar denemesi");
    await name.blur();
    await shot(page, "kisisel-bilgi", { meta, name, scope: page.getByRole("radiogroup", { name: "Katılımcı kapsamı" }) });

    const courses = page.getByRole("navigation", { name: "Dersler" });
    const boxes = courses.locator("input[type=checkbox]");
    const n = await boxes.count();
    const pickQuestions = async (count) => {
      const pick = page.locator("main section ul li").getByRole("button", { name: "Seç", exact: true });
      await pick.first().waitFor();
      for (let k = 0; k < count; k++) {
        await pick.first().click();
        await page.waitForTimeout(120);
      }
    };
    // İlk ders: kapsama al, havuzdan dört soru seç (videoda gösterilen)
    await boxes.nth(0).check();
    await shot(page, "kisisel-ders", { courses, first: courses.locator("li").first(), pool: page.locator("main section ul li").getByRole("button", { name: "Seç", exact: true }).first() });
    await pickQuestions(4);
    const order = page.locator("aside", { has: page.locator("#print-order") });
    await shot(page, "kisisel-secildi", { courses, first: courses.locator("li").first(), order, chosen: page.locator("main section ul li.ring-brand-600").first() });
    // Diğer dersler
    for (let i = 1; i < n; i++) {
      await boxes.nth(i).check();
      await pickQuestions(4);
    }
    const bar = page.locator("main div.sticky.bottom-0");
    const previewBtn = page.getByRole("button", { name: "Kitapçıkları önizle" });
    await shot(page, "kisisel-hazir", { bar, total: bar.getByText("soru seçildi", { exact: false }), courses, preview: previewBtn });
    await previewBtn.click();
    const head = page.locator("#period-preview");
    await head.waitFor();
    await page.waitForTimeout(800);
    const create = page.getByRole("button", { name: "Denemeyi ve kitapçıkları oluştur" });
    await shot(page, "kisisel-onizleme", { head, section: card(head), create });
    await create.click();
    await page.waitForURL(/\/kurum\/denemeler\/(?!kisisel)[^/?]+/, { timeout: 60_000 });
    await page.locator("main h1").first().waitFor();
    await shot(page, "kisisel-olustu", { title: page.locator("main h1").first(), print: page.getByRole("link", { name: "Kitapçık ve optikleri yazdır" }).or(page.getByRole("button", { name: "Kitapçık ve optikleri yazdır" })) });
  },

  /** Yönetici resmî dönem sınavı sonuçlarını şablonla aktarır, denemelerle karşılaştırmayı açar. */
  "resmi-sonuclar": async ({ page, browser }) => {
    await page.goto(`${BASE}/kurum/hazirlik/resmi-sonuclar`);
    const template = page.getByRole("button", { name: "Excel şablonunu indir" });
    await shot(page, "resmi-sablon", { template, form: page.locator("main form").first() });
    const [download] = await Promise.all([page.waitForEvent("download"), template.click()]);
    const { default: readXlsx } = await import(new URL("../../node_modules/read-excel-file/node/index.js", import.meta.url).href);
    const [headers, ...rows] = await readXlsx(await download.path());
    const rand = seeded(11);
    // Puan: öğrenciye göre tutarlı bir düzey; birkaç öğrenci sınava girmedi (G)
    const level = new Map();
    const filled = rows.map((r) => {
      if (!level.has(r[0])) level.set(r[0], 35 + rand() * 50);
      const score = rand() < 0.04 ? "G" : String(Math.round(Math.min(100, Math.max(5, level.get(r[0]) + (rand() - 0.5) * 30))));
      return [...r.slice(0, 4), score];
    });
    const sheet = await browser.newPage({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2 });
    await sheet.setContent(sheetHtml(download.suggestedFilename(), headers, filled.slice(0, 14)));
    await shot(sheet, "resmi-excel", { score: sheet.locator("td:nth-child(6)").nth(1) }, { settle: 200 });
    await sheet.close();

    await page.locator("main input[type=file]").setInputFiles({ name: download.suggestedFilename(), mimeType: XLSX, buffer: await xlsx(headers, filled, "Resmî Sonuçlar") });
    const previewBtn = page.getByRole("button", { name: "Önizle" });
    await previewBtn.click();
    const summary = page.locator("main section", { hasText: "Aktarım özeti" });
    await summary.waitFor();
    const approve = page.getByRole("button", { name: "Aktarımı onayla" });
    await shot(page, "resmi-onizleme", { summary, counts: summary.locator("ul").first(), approve });
    await approve.click();
    const compare = page.getByRole("link", { name: "Karşılaştırmayı gör" });
    await compare.waitFor();
    await shot(page, "resmi-aktarildi", { done: page.getByRole("heading", { name: "Aktarım tamamlandı" }), compare });
    await compare.click();
    await page.waitForURL(/view=sonuclar/);
    await page.locator("main table").first().waitFor();
    await shot(page, "resmi-karsilastirma", { table: page.locator("main table").first(), first: page.locator("main tbody tr").first() });
  },
  /** Yönetici gelecek dönemin derslerini Excel'den aktarır; katalogda olmayan dersler oluşturulur. */
  "donem-dersleri": async ({ page, browser }) => {
    const students = (await classStudents(page, "Cumartesi grubu")).slice(0, 6);
    const rows = students.flatMap(({ no, name }, i) =>
      NEXT_TERM.filter((_, j) => (i + j) % 4 !== 3).map(([code, subject, credit]) => [no, name, code, subject, "Zorunlu", credit, "1", "2"]));
    const headers = ["Öğrenci No", "Ad Soyad", "Ders Kodu", "Ders Adı", "Kategori", "Kredi", "Oturum", "Ders Dönemi"];
    const sheet = await browser.newPage({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2 });
    await sheet.setContent(sheetHtml("donemlik-dersler-2.xlsx", headers, rows.slice(0, 14)));
    await shot(sheet, "donem-excel", { header: sheet.locator("tr").nth(1) }, { settle: 200 });
    await sheet.close();

    await page.goto(`${BASE}/kurum/ogrenciler/donem-dersleri`);
    const form = page.locator("main form").first();
    const term = form.getByLabel("Kayıt dönemi");
    await term.selectOption("2");
    await form.locator("input[type=file]").setInputFiles({ name: "donemlik-dersler-2.xlsx", mimeType: XLSX, buffer: await xlsx(headers, rows, "Dönemlik Dersler") });
    const create = form.getByLabel("Eksik dersleri katalogda oluştur");
    await create.check();
    const previewBtn = form.getByRole("button", { name: "Önizle" });
    await shot(page, "donem-form", { form, term, file: form.locator("input[type=file]"), create: form.locator("label", { hasText: "Eksik dersleri" }), preview: previewBtn });
    await previewBtn.click();
    const summary = page.locator("main section", { hasText: "Aktarım özeti" });
    await summary.waitFor();
    const approve = page.getByRole("button", { name: "Aktarımı onayla" });
    await page.locator("main details", { hasText: "Öğrenci ve ders eşleştirmeleri" }).locator("summary").click();
    await approve.scrollIntoViewIfNeeded();
    await shot(page, "donem-onizleme", { summary, counts: summary.locator("ul").first(), approve });
    await approve.click();
    const done = page.getByRole("heading", { name: "Aktarım tamamlandı" });
    await done.waitFor();
    await done.scrollIntoViewIfNeeded();
    await shot(page, "donem-aktarildi", { done, section: page.locator("main section", { has: done }), next: page.getByRole("link", { name: "Deneme hazırla" }) });
  },


  /* ---------------- Ortaokul birimi (UNITS: MIDDLE_SCHOOL) ---------------- */

  /** Yönetici bugün gelmeyenlerin velilerine bildirir: WhatsApp ile ya da telefonla bildirildi diye işaretler. */
  "gelmeyenleri-bildirmek": async ({ page, browser }) => {
    await page.goto(`${BASE}/kurum/yoklama`);
    const panel = page.locator("section[aria-labelledby=veliye-bildir]");
    await panel.waitFor();
    const pendingRows = panel.locator("li").filter({ has: page.getByRole("button", { name: "Kopyala" }) });
    if ((await pendingRows.count()) < 2) throw new Error("Bildirilmemiş en az iki öğrenci bekleniyordu (hafta içi çekin).");
    const first = pendingRows.first();
    const name = (await first.locator("span.font-semibold").textContent()).trim();
    const row = panel.locator("li", { hasText: name });
    await panel.scrollIntoViewIfNeeded();
    await shot(page, "bildir-liste", { panel, row, whatsapp: first.getByRole("button", { name: /WhatsApp/ }), done: panel.locator("li", { hasText: "Bildirildi" }).first(), count: panel.getByText("veliye bildirilmedi", { exact: false }) });
    await page.evaluate(() => { window.open = (url) => { window.__wa = String(url); return null; }; });
    await first.getByRole("button", { name: /WhatsApp/ }).click();
    await row.getByText("Bildirildi", { exact: false }).waitFor();
    await shot(page, "bildir-gonderildi", { row, status: row.getByText("Bildirildi", { exact: false }), panel });

    // Velinin telefonundaki mesaj
    const wa = await page.evaluate(() => window.__wa);
    const text = new URL(wa).searchParams.get("text") ?? "";
    const phone = await browser.newContext(PHONE);
    const vp = await phone.newPage();
    await vp.setContent(messageHtml(text));
    await shot(vp, "bildir-telefon", { bubble: vp.locator(".bubble") }, { settle: 200 });
    await phone.close();

    // İkinci veli telefonla arandı: "Bildirildi"
    const second = pendingRows.first();
    const name2 = (await second.locator("span.font-semibold").textContent()).trim();
    const row2 = panel.locator("li", { hasText: name2 });
    await shot(page, "bildir-elle", { row: row2, manual: second.getByRole("button", { name: "Bildirildi", exact: true }) });
    await second.getByRole("button", { name: "Bildirildi", exact: true }).click();
    await row2.getByText("Bildirildi", { exact: false }).first().waitFor();
    await page.waitForLoadState("networkidle");
    await shot(page, "bildir-tamam", { panel, row: row2, count: panel.locator("h2 + span") });
  },

  /** Yönetici okulun verdiği performans görevini kaydeder, teslim edenleri işaretler; Özet'te kalan gün görünür. */
  "performans-gorevi": async ({ page }) => {
    await page.goto(`${BASE}/kurum/odevler?new=1`);
    const form = page.locator("main form").filter({ has: page.locator("input[name=kind]") });
    await form.locator("label", { hasText: "Performans görevi" }).click();
    const box = card(form);
    await form.locator("select").nth(0).selectOption({ label: "8-A" });
    await selectByText(form.locator("select").nth(1), "Fen");
    await form.locator("input[type=text], input:not([type])").first().fill(TASK);
    await form.locator("textarea").fill("Okulun verdiği görev: deney düzeneği, gözlem tablosu ve sonuç yorumu.");
    await form.locator("input[type=date]").fill(new Date(Date.now() + 8 * 864e5).toISOString().slice(0, 10));
    await form.locator("textarea").blur();
    const submit = form.getByRole("button", { name: "Görevi kaydet" });
    await shot(page, "gorev-form", { card: box, kind: form.locator("fieldset").first(), title: form.locator("input[type=text], input:not([type])").first(), submit });
    await submit.click();
    const done = page.getByText("Performans görevi oluşturuldu", { exact: false });
    await done.waitFor();
    const row = page.locator("main tr", { hasText: TASK }).first();
    await shot(page, "gorev-verildi", { done, row });

    await page.goto(BASE + (await row.locator("a").first().getAttribute("href")));
    const r = (i) => page.locator("main tbody tr").nth(i).getByRole("button", { name: "Teslim etti", exact: true });
    await r(0).waitFor();
    await shot(page, "gorev-detay", { a: r(0) });
    for (const i of [0, 2, 3, 6]) {
      await r(i).click();
      await page.waitForLoadState("networkidle");
    }
    await shot(page, "gorev-isaretli", { a: r(0), b: r(3), summary: page.getByText("Teslim etti:", { exact: false }).first() });

    await page.goto(`${BASE}/kurum`);
    const item = page.locator("main li", { hasText: TASK }).first();
    await item.waitFor();
    await item.scrollIntoViewIfNeeded();
    await shot(page, "gorev-ozet", { item, section: item.locator("xpath=ancestor::ul[1]") });
  },

  /** Yönetici okul notlarını Excel şablonuyla toplu aktarır. */
  "okul-notlari-aktarmak": async ({ page, browser }) => {
    await page.goto(`${BASE}/kurum/okul-notlari`);
    await page.getByRole("link", { name: "8-A", exact: true }).click();
    await page.waitForURL(/class=/);
    const listUrl = page.url();
    const open = page.getByRole("link", { name: "Excel’den aktar" });
    await shot(page, "okulnot-liste", { open, table: page.locator("main table") });
    await open.click();
    await page.waitForURL(/okul-notlari\/aktar/);
    const template = page.getByRole("button", { name: "Excel şablonunu indir" });
    await shot(page, "okulnot-aktar", { template, filters: page.locator("main form").first() });
    const [download] = await Promise.all([page.waitForEvent("download"), template.click()]);
    const { default: readXlsx } = await import(new URL("../../node_modules/read-excel-file/node/index.js", import.meta.url).href);
    const [headers, ...rows] = await readXlsx(await download.path());
    const p1 = headers.indexOf("1. Performans"), p2 = headers.indexOf("2. Performans");
    if (p1 < 0 || p2 < 0) throw new Error(`Şablon başlıkları beklenmedik: ${headers.join(", ")}`);
    const rand = seeded(5);
    const filled = rows.map((r) => r.map((v, i) => (i === p2 ? Math.round(Math.min(100, Math.max(30, Number(r[p1] ?? 70) + (rand() - 0.4) * 16))) : v)));
    const sheet = await browser.newPage({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2 });
    await sheet.setContent(sheetHtml(download.suggestedFilename(), headers, filled.slice(0, 14)));
    await shot(sheet, "okulnot-excel", { col: sheet.locator(`tr:nth-child(2) td:nth-child(${p2 + 2})`) }, { settle: 200 });
    await sheet.close();

    await page.locator("main input[type=file]").setInputFiles({ name: download.suggestedFilename(), mimeType: XLSX, buffer: await xlsx(headers, filled, "Okul Notları") });
    await page.getByRole("button", { name: "Önizle" }).click();
    const summary = page.locator("main section", { hasText: "Aktarım özeti" });
    await summary.waitFor();
    const approve = page.getByRole("button", { name: "Aktarımı onayla" });
    await shot(page, "okulnot-onizleme", { summary, counts: summary.locator("ul").first(), approve });
    await approve.click();
    const done = page.getByRole("heading", { name: "Aktarım tamamlandı" });
    await done.waitFor();
    await shot(page, "okulnot-aktarildi", { done, section: page.locator("main section", { has: done }) });
    await page.goto(listUrl);
    // Dersin çizelgesi: 2. performans dolu, dönem puanı güncel
    const subject = page.getByRole("navigation", { name: "Dersler" }).getByRole("link").nth(1);
    await subject.click();
    await page.waitForURL(/subject=/);
    await page.locator("main table").waitFor();
    await shot(page, "okulnot-ders", { table: page.locator("main table"), p2: page.locator("main thead th").nth(4), score: page.locator("main thead th").nth(5) });
  },

  /* ---------------- Örgün lise okul paketi (UNITS: HIGH_SCHOOL) ---------------- */

  /** Etüt mesulü okul yazılısı notunu çizelgeye girer; düşen not Özet'te görünür. */
  "okul-notu-girmek": async ({ page }) => {
    await page.goto(`${BASE}/kurum/okul-notlari`);
    await page.getByRole("link", { name: "9-A", exact: true }).click();
    await page.waitForURL(/class=/);
    // 2. yazılısı girilmemiş ders (örnek veride ilk iki dersin 2. yazılısı var)
    const pill = page.getByRole("navigation", { name: "Dersler" }).getByRole("link").nth(3);
    const subjectName = (await pill.textContent()).trim();
    await shot(page, "lnot-ozet", { table: page.locator("main table"), pill, weak: page.locator("main tbody td.text-red-700").first() });
    await pill.click();
    await page.waitForURL(/subject=/);
    const rows = page.locator("main tbody tr");
    await rows.first().waitFor();
    const input = (i) => rows.nth(i).getByRole("textbox", { name: /2\. yazılı$/ });
    await shot(page, "lnot-ders", { table: page.locator("main table"), first: input(0), col: page.locator("main thead th").nth(2) });
    // İlk öğrencinin 2. yazılısı 1. yazılısından çok düşük (Özet'te "notu düşen")
    const exam1 = Number((await rows.nth(0).getByRole("textbox", { name: /1\. yazılı$/ }).inputValue()).replace(",", "."));
    const values = [Math.max(5, Math.round(exam1 - 40)), 78, 64, 85, 71];
    const dropped = (await rows.nth(0).locator("td").first().evaluate((td) => td.firstChild.textContent)).trim();
    for (const [i, v] of values.entries()) {
      await input(i).fill(String(v));
      await input(i).press("Enter");
      await page.waitForLoadState("networkidle");
    }
    await rows.nth(values.length - 1).getByText("kaydedildi ✓", { exact: false }).waitFor();
    await shot(page, "lnot-girildi", { first: input(0), last: input(values.length - 1), score: rows.nth(0).locator("td").last(), saved: rows.nth(values.length - 1).getByText("kaydedildi ✓", { exact: false }) });

    await page.goto(`${BASE}/kurum`);
    // Düşüşler büyükten küçüğe sıralanır; 40 puanlık düşüş listenin başına gelir
    const drops = page.getByRole("heading", { name: "Notu düşen öğrenciler" }).locator("xpath=../..");
    const dropRow = drops.locator("li", { hasText: dropped }).filter({ hasText: subjectName }).first();
    await dropRow.waitFor();
    await dropRow.scrollIntoViewIfNeeded();
    await shot(page, "lnot-dusen", { drops, row: dropRow });
  },

  /** Okul devamsızlığı gün sayısını girmek; sınıra yaklaşan uyarılır. */
  "okul-devamsizligi": async ({ page }) => {
    await page.goto(`${BASE}/kurum/okul-devamsizligi`);
    await page.getByRole("link", { name: "9-B", exact: true }).click();
    await page.waitForURL(/class=/);
    const rows = page.locator("main tbody tr");
    await rows.first().waitFor();
    const near = rows.filter({ hasText: /Sınıra yaklaşıyor|Sınırı aştı/ }).first();
    await shot(page, "devam-liste", { table: page.locator("main table"), near, status: near.locator("td").last() });
    // Uyarısı olmayan ilk öğrenciye bu dönem 8 gün özürsüz
    const idx = await rows.evaluateAll((trs) => trs.findIndex((tr) => !tr.cells[tr.cells.length - 1].innerText.includes("Sınır")));
    const row = rows.nth(idx);
    const unexcused = row.getByRole("textbox", { name: /özürsüz gün$/ });
    await shot(page, "devam-satir", { row, input: unexcused });
    await unexcused.fill("8");
    await unexcused.press("Enter");
    await row.getByText("kaydedildi ✓", { exact: false }).waitFor();
    await shot(page, "devam-girildi", { row, input: unexcused, status: row.locator("td").last() });
    const limits = page.locator("main section", { hasText: "Devamsızlık sınırı" });
    await limits.scrollIntoViewIfNeeded();
    await shot(page, "devam-sinir", { limits });
  },
};

/** Tür birimlerinde çekilen videolar: id → birim türü (lib.mjs TYPED_UNITS). Diğerleri genel örnek kurumda (SAMPLE) çekilir. */
const UNITS = {
  "ezber-takibi": "INTERNAL_COURSES",
  "devre-karnesi": "INTERNAL_COURSES",
  "seviye-gecisi": "INTERNAL_COURSES",
  "donem-denemesi": "OPEN_HIGH_SCHOOL",
  "donem-dersleri": "OPEN_HIGH_SCHOOL",
  "resmi-sonuclar": "OPEN_HIGH_SCHOOL",  "gelmeyenleri-bildirmek": "MIDDLE_SCHOOL",
  "performans-gorevi": "MIDDLE_SCHOOL",
  "okul-notlari-aktarmak": "MIDDLE_SCHOOL",
  "okul-notu-girmek": "HIGH_SCHOOL",
  "okul-devamsizligi": "HIGH_SCHOOL",
};

/** Ortaokul videosunda kaydedilen performans görevi. */
const TASK = "Basınç deney raporu";

/** Velinin telefonunda mesaj (videoda bildirimin nasıl göründüğü; sade bir mesaj balonu). */
function messageHtml(text) {
  const esc = (t) => t.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/\n/g, "<br>");
  return `<!doctype html><html><head><meta name="viewport" content="width=device-width,initial-scale=1"></head><body style="margin:0;font:17px -apple-system,Helvetica,Arial,sans-serif;background:#efeae2;min-height:100vh">
<div style="background:#fff;padding:18px 16px;border-bottom:1px solid #ddd;font-weight:600">Örnek Ortaokul</div>
<div style="padding:20px 12px"><div class="bubble" style="background:#fff;border-radius:12px;padding:12px 14px;line-height:1.45;box-shadow:0 1px 1px rgba(0,0,0,.12);max-width:88%">${esc(text)}</div></div>
</body></html>`;
}

/** Ezber videosunda eklenen parça. */
const PART = "Rahmân 26–50";

/** Açık lise videosunda aktarılan gelecek dönem dersleri (kod, ad, kredi). Katalogda yoklar; aktarımda oluşturulur. */
const NEXT_TERM = [["102", "Türk Dili ve Edebiyatı 6", 4], ["206", "Matematik 4", 4], ["312", "Fizik 3", 2], ["413", "Tarih 4", 2]];

const XLSX = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";

/** Başlık ve satırlardan .xlsx (ana uygulamanın write-excel-file paketiyle). */
async function xlsx(headers, rows, sheet) {
  const { default: write } = await import(new URL("../../node_modules/write-excel-file/node/index.js", import.meta.url).href);
  const data = [headers, ...rows].map((r) => r.map((v) => (v === null || v === undefined || v === "" ? null : { value: String(v) })));
  return write(data, { sheet, buffer: true });
}

/**
 * PDF'den kesilecek uydurma test (9. sınıf matematik); cevaplar: B C D C D E.
 * Sorular tam genişlikte ve düzenleri farklı (satır sayısı, şık dizilişi): düzeni aynı kısa sorular uygulamanın görsel parmak izinde birbirine çok yakın çıkıp
 * "aynı görsel" uyarısı verir (cols: şıkların sütun sayısı).
 */
const TEST = [
  ["A = {1, 2, 3, 4} ve B = {3, 4, 5} kümeleri veriliyor. Buna göre A ∩ B kümesinin eleman sayısı kaçtır?", ["1", "2", "3", "4", "5"], "B", 5],
  ["Bir sayının 2 katının 5 eksiği 11'dir. Bu durum 2x − 5 = 11 denklemiyle gösterildiğine göre x kaçtır?", ["3", "6", "8", "9", "11"], "C", 1],
  ["Bir dik üçgenin dik kenarları 3 cm ve 4 cm'dir. Buna göre 3² + 4² toplamı aşağıdakilerden hangisine eşittir?", ["7", "12", "14", "25", "49"], "D", 3],
  ["Yalnızca 1'e ve kendisine bölünebilen, 1'den büyük doğal sayılara asal sayı denir. Buna göre aşağıdakilerden hangisi asal sayıdır?", ["21", "27", "29", "33", "39"], "C", 1],
  ["36 ile 48 sayılarının en büyük ortak böleni kaçtır?", ["4", "6", "8", "12", "24"], "D", 3],
  ["(−3) · (−4) + 2 işleminin sonucu kaçtır?", ["−14", "−10", "10", "12", "14"], "E", 5],
];


function testHtml() {
  const q = TEST.map(([stem, opts, , cols], i) => `<div class="q"><p><b>${i + 1}.</b> ${stem}</p><ol style="grid-template-columns:repeat(${cols},1fr)">${opts.map((o, j) => `<li><b>${"ABCDE"[j]})</b> ${o}</li>`).join("")}</ol></div>`).join("");
  return `<!doctype html><html><head><style>
  @page{size:A4;margin:18mm}
  body{font:12.5pt Georgia,serif;color:#111}
  h1{font:bold 14pt Arial,sans-serif;border-bottom:2px solid #111;padding-bottom:6px;margin:0 0 22px}
  .q{margin:0 0 30px;break-inside:avoid}
  .q p{margin:0 0 10px;line-height:1.45}
  ol{list-style:none;margin:0;padding:0 0 0 18px;display:grid;row-gap:6px}
  </style></head><body><h1>9. Sınıf Matematik · Tarama Testi</h1>${q}</body></html>`;
}

/** Sınıftaki öğrencilerin numarası ve adı (öğrenci listesinden). */
async function classStudents(page, className) {
  await page.goto(`${BASE}/kurum/ogrenciler`);
  await page.locator("main select[name=class]").selectOption({ label: className });
  await page.getByRole("button", { name: "Filtrele", exact: true }).click();
  await page.waitForURL(/class=/);
  const rows = page.locator("main tbody tr", { hasText: className });
  await rows.first().waitFor();
  // Sütunlar: No, Ad Soyad, Sınıf, Telefon, Veli, …
  return rows.evaluateAll((trs) => trs.map((tr) => ({ no: tr.cells[0].innerText.trim(), name: tr.cells[1].innerText.trim(), parent: tr.cells[4].innerText.trim() })));
}

/** Tekrarlanabilir rastgele sayı (her çekimde aynı anahtar ve cevaplar). */
function seeded(seed) {
  let x = seed;
  return () => ((x = (x * 1103515245 + 12345) % 2147483648) / 2147483648);
}

/** Yeni sınıfa yüklenen öğrenciler (uydurma adlar). Numara boş: sıradaki numaralar verilir. */
const NEW_STUDENTS = [
  ["Aras", "Demirci", "Selami Demirci"],
  ["Berk", "Kılıç", "Hakan Kılıç"],
  ["Cem", "Yalçın", "Nurettin Yalçın"],
  ["Doruk", "Aksu", "Oğuz Aksu"],
  ["Emir", "Tunç", "Sezgin Tunç"],
  ["Eren", "Karaca", "Murat Karaca"],
  ["Kerem", "Öztürk", "Aydın Öztürk"],
  ["Yiğit", "Bulut", "Tarık Bulut"],
];

/** Excel dosyasının nasıl görüneceğini gösteren tablo (videoda dosyanın içeriği olarak). */
function sheetHtml(file, cols, rows) {
  const head = ["", ...cols.map((_, i) => String.fromCharCode(65 + i))];
  const cell = (v, extra = "") => `<td style="border:1px solid #d9dcd6;padding:9px 14px;${extra}">${v ?? ""}</td>`;
  const body = [cols, ...rows].map((r, i) => `<tr>${cell(i + 1, "background:#f3f4f1;color:#777;text-align:center;width:40px")}${r.map((v) => cell(v, i === 0 ? "font-weight:600;background:#eef6ee" : "")).join("")}</tr>`).join("");
  return `<!doctype html><html><body style="margin:0;font:17px Arial,sans-serif;color:#222;background:#fff">
<div style="background:#217346;color:#fff;padding:12px 20px;font-size:18px">${file}</div>
<table style="border-collapse:collapse;margin:0;width:100%">
<tr>${head.map((h) => `<td style="border:1px solid #d9dcd6;background:#f3f4f1;color:#777;text-align:center;padding:6px">${h}</td>`).join("")}</tr>${body}</table></body></html>`;
}

/** Seçenek metninde geçen ilk seçeneği seçer (selectOption yalnızca tam eşleşen etiketi kabul eder). */
async function selectByText(select, text) {
  const value = await select.locator("option", { hasText: text }).first().getAttribute("value");
  await select.selectOption(value);
}

async function main() {
  const only = process.argv.slice(2);
  const unknown = only.filter((id) => !FLOWS[id]);
  if (unknown.length) throw new Error(`Bilinmeyen video: ${unknown.join(", ")}. Seçenekler: ${Object.keys(FLOWS).join(", ")}`);

  const chosen = Object.keys(FLOWS).filter((id) => !only.length || only.includes(id));
  const browser = await chromium.launch({ executablePath: process.env.CHROME || undefined });
  try {
    // Her birim yalnızca gerekirse kurulur. SAMPLE_ID: denemelerde var olan örnek kurumu kullan (her çalıştırmada yeni kurum açılmasın)
    const contexts = {};
    const contextFor = async (type) => {
      if (contexts[type]) return contexts[type];
      if (type === "SAMPLE") {
        const sample = process.env.SAMPLE_ID ? { id: process.env.SAMPLE_ID } : await setupSampleInstitution();
        contexts[type] = { browser, page: await ownerPage(browser, sample.id), sample };
      } else {
        const unit = await setupTypedUnit(type);
        contexts[type] = { browser, page: await ownerPage(browser, unit.id, unit.owner), sample: unit };
      }
      return contexts[type];
    };
    for (const id of chosen) {
      console.log(`— ${id}`);
      await FLOWS[id](await contextFor(UNITS[id] ?? "SAMPLE"));
    }
  } finally {
    await browser.close();
  }
  await finish({ merge: only.length > 0 });
}

await main();
