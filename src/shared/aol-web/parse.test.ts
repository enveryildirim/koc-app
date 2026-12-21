import { describe, expect, it } from "vitest";
import { AolLayoutError, alertMessages, decodeCp1254, encodeFormCp1254, hiddenFields, parseAolTerm, parseCredits, parseExamEntry, parseTermCourses, parseTranscript } from "./parse";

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

// Yapay sayfalar: sitenin not dökümü (grdBasarili/grdBasarisiz), Kredi Bilgileri ve Sınav Giriş Belgesi yapısı
const transcriptPage = (id: string, rows: string) => `<html><body><h3>Başarılı Dersleri</h3><table id="${id}">
<tr><th>DERS KODU</th><th>DERS ADI</th><th>KATEGORİ</th><th>SINAV PUANI</th><th>NOTU</th><th>KREDİ</th><th>SINAV DURUMU</th><th>DÖNEM</th><th>EK DÖNEM</th></tr>
${rows}</table></body></html>`;

describe("parseTranscript", () => {
  it("başarılı ve başarısız dersleri dönemiyle okur; sınavı yapılmamış satırda puan boş", () => {
    const passed = parseTranscript(transcriptPage("grdBasarili", "<tr><td>111</td><td>DİN KÜLTÜRÜ 1</td><td>ORTAK</td><td>80</td><td>4</td><td>2</td><td>GİRDİ</td><td>2025-1</td><td>&nbsp;</td></tr>"), true);
    expect(passed).toEqual([{ code: "111", name: "DİN KÜLTÜRÜ 1", credit: 2, score: 80, grade: 4, examStatus: "GİRDİ", term: "2025-1", passed: true }]);
    const failed = parseTranscript(transcriptPage("grdBasarisiz", `
<tr><td>998</td><td>MATEMATİK - 1</td><td>ORTAK</td><td>10</td><td>1</td><td>5</td><td>GİRDİ</td><td>2025-1</td><td></td></tr>
<tr><td>163</td><td>MATEMATİK - 3</td><td>ORTAK</td><td></td><td></td><td>5</td><td></td><td>2026-1</td><td></td></tr>`), false);
    expect(failed.map((r) => [r.code, r.score, r.examStatus, r.term, r.passed])).toEqual([["998", 10, "GİRDİ", "2025-1", false], ["163", null, null, "2026-1", false]]);
  });

  it("ders yoksa boş liste, sayfa tanınmazsa yapı hatası", () => {
    expect(parseTranscript("<html><body>Başarılı Dersleri</body></html>", true)).toEqual([]);
    expect(() => parseTranscript("<html><body>Bakım</body></html>", true)).toThrow(AolLayoutError);
  });
});

describe("parseCredits", () => {
  it("toplam kredi, mezuniyet kredisi ve kalan zorunlu ders", () => {
    const html = `<span id="lblToplamKredi">56</span><span id="lblZorunluDers">46</span><span id="lblToplamKrediMzn">242</span>`;
    expect(parseCredits(html)).toEqual({ earned: 56, required: 242, remainingRequiredCourses: 46 });
    expect(() => parseCredits("<span>yok</span>")).toThrow(AolLayoutError);
  });
});

describe("parseExamEntry", () => {
  it("oturumları tarih, yer, salon, sıra ve derslerle okur; kişisel alanları almaz", () => {
    const html = `<span id="lblBabaAdi">ALINMAZ</span>
<span id="lblOkul">Örnek Lisesi</span><span id="lblIl_Ilce">MERKEZ/ÖRNEK</span>
<span id="lbl1_1">20/12/2026 10:00 (Türkiye Saati İle)</span><span id="lbl1_2"><b>Salon No:</b> 5 - <b>Sıra No:</b> 4</span>
<table id="grdDersler1"><tr><th>Ders Kodu</th><th>Ders Adı</th><th>Kategori</th></tr><tr><td>163</td><td>MATEMATİK - 3</td><td>ORTAK</td></tr></table>
<span id="lblOkul2">Örnek Lisesi</span><span id="lblIl_Ilce2">MERKEZ/ÖRNEK</span>
<span id="lbl2_1">20/12/2026 14:00 (Türkiye Saati İle)</span><span id="lbl2_2"><b>Salon No:</b> 6 - <b>Sıra No:</b> 20</span>
<table id="grdDersler2"><tr><th>Ders Kodu</th><th>Ders Adı</th><th>Kategori</th></tr><tr><td>999</td><td>MATEMATİK - 2</td><td>ORTAK</td></tr></table>`;
    const sessions = parseExamEntry(html);
    expect(sessions).toEqual([
      { session: 1, startsAt: "2026-12-20T10:00", place: "Örnek Lisesi", district: "MERKEZ/ÖRNEK", room: "5", seat: "4", courses: [{ code: "163", name: "MATEMATİK - 3" }] },
      { session: 2, startsAt: "2026-12-20T14:00", place: "Örnek Lisesi", district: "MERKEZ/ÖRNEK", room: "6", seat: "20", courses: [{ code: "999", name: "MATEMATİK - 2" }] },
    ]);
    expect(JSON.stringify(sessions)).not.toContain("ALINMAZ");
    expect(parseExamEntry("<html>belge yayımlanmadı</html>")).toEqual([]);
  });
});
