/**
 * Hazır şablon paketleri: yeni birimin ders ve düzey kataloğu. Kurum taşıma paketiyle aynı yoldan içe aktarılır
 * (önizleme, hedefte olan atlanır, hiçbir kayıt silinmez). Kod boşsa addan önerilir.
 * Hangi birim türüne önerildiği kurum deneyimindedir (app/kurum/_turler, `transferTemplate`).
 * Açık lise şablonu AÖL ders kodları listesi gelince eklenecek (uydurma kod konmaz).
 */
type TemplateSubject = { name: string; code?: string; kind: "SCHOOL" | "VOCATIONAL" | "RELIGIOUS" | "PREP" | "STUDY" };
type TemplateLevel = { name: string; order: number };
export type TransferTemplate = {
  name: string;
  description: string;
  subjects: TemplateSubject[];
  levels: TemplateLevel[];
};

const school = (...names: string[]): TemplateSubject[] => names.map((name) => ({ name, kind: "SCHOOL" }));
const STUDY: TemplateSubject = { name: "Etüt", kind: "STUDY" };

export const TRANSFER_TEMPLATES = {
  MEB_MIDDLE: {
    name: "Ortaokul: MEB dersleri",
    description: "5–8. sınıf düzeyleri ve ortaokulun zorunlu dersleri, sık seçilen iki seçmeli ders ve etüt.",
    subjects: [
      ...school(
        "Türkçe", "Matematik", "Fen Bilimleri", "Sosyal Bilgiler", "T.C. İnkılap Tarihi ve Atatürkçülük", "İngilizce",
        "Din Kültürü ve Ahlak Bilgisi", "Görsel Sanatlar", "Müzik", "Beden Eğitimi ve Spor", "Teknoloji ve Tasarım",
        "Bilişim Teknolojileri ve Yazılım", "Kur'an-ı Kerim", "Peygamberimizin Hayatı",
      ),
      STUDY,
    ],
    levels: [5, 6, 7, 8].map((n) => ({ name: String(n), order: n })),
  },
  MEB_HIGH: {
    name: "Örgün lise: MEB dersleri",
    description: "9–12. sınıf düzeyleri ve Anadolu lisesinin ortak dersleri, sık seçilen seçmeli dersler ve etüt.",
    subjects: [
      ...school(
        "Türk Dili ve Edebiyatı", "Matematik", "Fizik", "Kimya", "Biyoloji", "Tarih", "T.C. İnkılap Tarihi ve Atatürkçülük",
        "Coğrafya", "Felsefe", "Din Kültürü ve Ahlak Bilgisi", "İngilizce", "Beden Eğitimi ve Spor", "Görsel Sanatlar", "Müzik",
        "Sağlık Bilgisi ve Trafik Kültürü", "Psikoloji", "Sosyoloji", "Mantık",
      ),
      STUDY,
    ],
    levels: [9, 10, 11, 12].map((n) => ({ name: String(n), order: n })),
  },
  INTERNAL_LEVELS: {
    name: "Dahili ders: Seviye dersleri",
    description: "Seviye-1 ve Seviye-2 düzeyleri, dinî dersler ve etüt. Müfredat konuları şablonda yoktur.",
    subjects: [
      ...["Kur'ân-ı Kerîm", "Tecvid", "İlmihal", "Kitâbet", "Ezber", "İslam Tarihi"].map((name): TemplateSubject => ({ name, kind: "RELIGIOUS" })),
      STUDY,
    ],
    levels: [{ name: "Seviye-1", order: 1 }, { name: "Seviye-2", order: 2 }],
  },
} satisfies Record<string, TransferTemplate>;

export type TransferTemplateKey = keyof typeof TRANSFER_TEMPLATES;

export function isTransferTemplate(value: unknown): value is TransferTemplateKey {
  return typeof value === "string" && Object.hasOwn(TRANSFER_TEMPLATES, value);
}

/** Şablonun kurum taşıma paketindeki katalog parçası. */
export function templateCatalog(key: TransferTemplateKey) {
  const t: TransferTemplate = TRANSFER_TEMPLATES[key];
  return {
    subjects: t.subjects.map((s) => ({ name: s.name, code: s.code ?? "", kind: s.kind })),
    levels: t.levels.map((l) => ({ name: l.name, code: "", order: l.order })),
  };
}
