import { curriculumMarkdown } from "../index";

const example = curriculumMarkdown([
  {
    subject: "Matematik",
    grade: "8",
    unit: "Sayılar ve İşlemler",
    topic: "Çarpanlar ve Katlar",
    code: "",
    outcome: "Pozitif tam sayıların çarpanlarını bulur.",
    weeks: 2,
  },
]);

export const CURRICULUM_MARKDOWN_PROMPT = `Paylaştığım müfredat metnini, tabloyu veya dosyayı Ders Takip uygulamasının içe aktarabileceği Markdown biçimine dönüştür. Bu sohbette daha önce paylaştığım müfredatı da kullanabilirsin. Kaynak paylaşmadıysam ve yeni bir taslak hazırlamanı istemediysem müfredatı göndermemi iste.

- Her çıktı tek bir ders ve seviye içersin. Ders veya seviye belli değilse ya da istenen ders ve seviye seçilmeden birden çok müfredat paylaşıldıysa hangisini aktaracağımızı sor.
- İlk satırı “# Ders adı · Seviye” biçiminde yaz. Ayraç olarak iki yanında boşluk bulunan orta noktayı (·) kullan. Ders ve seviyeyi tabloya sütun olarak ekleme.
- Aşağıdaki beş sütunu aynı sırayla ve başlık ayıracıyla kullan. Her satırda beş hücre olsun ve konu adı boş kalmasın. Bir konuya tek bir süre verilmişse kazanımlarını aynı hücrede <br> ile ayır. Kaynak her kazanıma ayrı süre veriyorsa bunları ayrı satırlara yaz.
- Kaynaktaki sırayı, konu adlarını ve varsa kazanım kodlarını ve metinlerini koru. Üniteyi ilgili her satırda tekrar yaz. Kaynakta olmayan ünite, kazanım kodu ve kazanım hücrelerini boş bırak. Yeni bir taslak istenirse taslağı hazırla ve resmî kazanım kodu uydurma.
- “Süre (hafta)” hücresine o satırın ders haftası süresini 1 ile 20 arasında tam sayı olarak yaz. Tarih, saat, hafta numarası veya “hafta” sözcüğü yazma. Ders haftası süresi belirtilmemişse hücreyi boş bırak; uygulama bunu 1 hafta olarak okur.
- Her tablo satırını tek satırda tut. Hücre içindeki satır sonlarını <br> olarak, dikey çizgileri \\| olarak yaz.
- Sonucu tek bir \`\`\`markdown kod bloğunda ver. Kod bloğunun dışında açıklama, kaynak listesi veya ek başlık yazma. Bu örnekteki veriler yerine kendi çıktını yaz.

\`\`\`markdown
${example}
\`\`\``;
