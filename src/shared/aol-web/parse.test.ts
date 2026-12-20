import { describe, expect, it } from "vitest";
import { alertMessages, decodeCp1254, encodeFormCp1254, hiddenFields, parseAolTerm, parseTermCourses } from "./parse";

// Yapay sayfa: sitenin Dönem Dersleri yapısı (grdAktifDonem), gerçek öğrenci verisi değil
const page = (rows: string) => `<html><body><form>
<input type="hidden" name="__VIEWSTATE" id="__VIEWSTATE" value="abc+/=" />
<input type="hidden" name="__EVENTVALIDATION" value="xyz" />
<span id="PageHeader1_lblOgrenciAdi">ÖRNEK ÖĞRENCİ</span>
<span id="lblDonem">2026-1</span>
<table id="grdAktifDonem">
<tr><th>DERS KODU</th><th>DERS ADI</th><th>KATEGORİ</th><th>KREDİ</th><th>OTURUM</th><th>PUANI</th><th>NOTU</th><th>DÖNEM</th><th>SINAV DURUMU</th></tr>
${rows}
</table></form></body></html>`;

describe("parseTermCourses", () => {
  it("dersleri, boş hücreleri ve ondalık puanı okur", () => {
    const result = parseTermCourses(page(`
<tr><td>433</td><td>KİMYA - 3</td><td>Ortak</td><td>2</td><td>1</td><td>&nbsp;</td><td>&nbsp;</td><td>3</td><td>&nbsp;</td></tr>
<tr><td>998</td><td>MATEMATİK - 1</td><td>Ortak</td><td>5</td><td>2</td><td>45,5</td><td>2</td><td>1</td><td>BAŞARISIZ</td></tr>`));
    expect(result.term).toBe("2026-1");
    expect(result.studentName).toBe("ÖRNEK ÖĞRENCİ");
    expect(result.courses).toEqual([
      { code: "433", name: "KİMYA - 3", category: "Ortak", credit: 2, session: 1, score: null, grade: null, coursePeriod: 3, examStatus: null },
      { code: "998", name: "MATEMATİK - 1", category: "Ortak", credit: 5, session: 2, score: 45.5, grade: 2, coursePeriod: 1, examStatus: "BAŞARISIZ" },
    ]);
  });

  it("tek hücreli 'kayıt yok' satırını atlar, sayı olmayan puanı boş sayar", () => {
    const result = parseTermCourses(page(`
<tr><td colspan="9">Kayıt bulunamadı</td></tr>
<tr><td>115</td><td>TÜRK DİLİ VE EDEBİYATI - 5</td><td>Ortak</td><td>3</td><td>1</td><td>G</td><td></td><td>5</td><td>GİRMEDİ</td></tr>`));
    expect(result.courses).toHaveLength(1);
    expect(result.courses[0]).toMatchObject({ code: "115", score: null, examStatus: "GİRMEDİ" });
  });

  it("tablo yoksa ya da sütunlar farklıysa hata verir", () => {
    expect(() => parseTermCourses("<html><body>Bakım çalışması</body></html>")).toThrow("bulunamadı");
    expect(() => parseTermCourses('<table id="grdAktifDonem"><tr><th>A</th><th>B</th></tr></table>')).toThrow("farklı");
  });
});

describe("giriş sayfası", () => {
  it("gizli alanları ve alert iletisini okur", () => {
    expect(hiddenFields(page(""))).toEqual({ __VIEWSTATE: "abc+/=", __EVENTVALIDATION: "xyz" });
    const html = `<script>function uyar(mesaj){alert(mesaj)}</script><script>window.alert('Lütfen Öğrenci Numaranızı ve Şifrenizi Kontrol Ediniz..!');</script>`;
    expect(alertMessages(html)).toEqual(["Lütfen Öğrenci Numaranızı ve Şifrenizi Kontrol Ediniz..!"]);
  });

  it("AÖL dönem adını çözer", () => {
    expect(parseAolTerm("2026-1")).toEqual({ year: 2026, term: 1 });
    expect(parseAolTerm(" 2025 / 3 ")).toEqual({ year: 2025, term: 3 });
    expect(parseAolTerm("2026-4")).toBeNull();
    expect(parseAolTerm("")).toBeNull();
  });
});

describe("windows-1254", () => {
  it("Türkçe karakterleri sitenin kod sayfasıyla kodlar ve çözer", () => {
    expect(encodeFormCp1254({ txtSifre: "Şğİ ı1", a: "x&y=z" })).toBe("txtSifre=%DE%F0%DD+%FD1&a=x%26y%3Dz");
    expect(decodeCp1254(Uint8Array.of(0xde, 0xf0, 0xdd, 0xfd))).toBe("ŞğİI".replace("I", "ı"));
  });

  it("kod sayfasında olmayan karakteri HTML karakter başvurusuna çevirir", () => {
    expect(encodeFormCp1254({ s: "€✓" })).toBe("s=%80%26%2310003%3B");
  });
});
