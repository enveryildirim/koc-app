/**
 * Tür dosyalarının ortak tabanı: kurum panelindeki sayfaların, rapor sekmelerinin ve yeni deneme seçeneklerinin
 * kataloğu ve bir türün deneyim tanımının biçimi. Tür dosyaları (ortaokul, orgun-lise, acik-lise, dahili)
 * yalnızca bu dosyayı import eder; birbirini import etmez (ESLint). İş kuralı içermez, yalnızca seçim ve ad içerir.
 */
import type { ReportPeriod } from "@/modules/reporting";
import type { TransferTemplateKey } from "@/modules/transfer";
import type { Capability } from "@/modules/identity";
import type { HelpVideo } from "@/shared/help";
import type { SetupSpec } from "@/modules/reporting/server";
import { MCP_SETTINGS_PATH } from "@/shared/mcp";

/**
 * Kurum panelinin menüde yer alabilen sayfaları. `needs`: sayfanın menüde görünmesi için açık olması gereken
 * yeteneklerden biri (boşsa her zaman görünür). `hiddenBy`: bu yeteneklerden biri açıksa menüde görünmez (yerini başka
 * sayfa alır). Menüde olmayan sayfa da kendi adresinden açılır.
 */
export const PAGES = {
  ozet: { href: "/kurum", label: "Özet" },
  hazirlik: { href: "/kurum/hazirlik", label: "Hazırlık", needs: ["readiness"] },
  yoklama: { href: "/kurum/yoklama", label: "Yoklama", needs: ["attendance"] },
  degerlendirme: { href: "/kurum/degerlendirme", label: "Sözlü ve yazılı", needs: ["assessments"] },
  odevler: { href: "/kurum/odevler", label: "Ödevler", needs: ["homework"] },
  ezber: { href: "/kurum/ezber", label: "Ezber çizelgesi", needs: ["memorization"] },
  "okul-notlari": { href: "/kurum/okul-notlari", label: "Okul notları", needs: ["schoolRecords"] },
  "okul-devamsizligi": { href: "/kurum/okul-devamsizligi", label: "Okul devamsızlığı", needs: ["schoolRecords"] },
  denemeler: { href: "/kurum/denemeler", label: "Denemeler", needs: ["commonExams", "periodCourses"] },
  "soru-havuzu": { href: "/kurum/soru-havuzu", label: "Soru havuzu" },
  "yapay-zeka": { href: MCP_SETTINGS_PATH, label: "Yapay zekâ bağlantısı" },
  takip: { href: "/kurum/takip", label: "Haftalık takip", needs: ["attendance", "homework", "yearPlan"] },
  raporlar: { href: "/kurum/analiz", label: "Raporlar" },
  veli: { href: "/kurum/veli-karnesi", label: "Veli raporları", needs: ["parentReports"] },
  "devre-karnesi": { href: "/kurum/devre-karnesi", label: "Dönem karnesi", needs: ["parentReports"] },
  "seviye-gecisi": { href: "/kurum/seviye-gecisi", label: "Seviye geçişi", needs: ["levelPromotion"] },
  program: { href: "/kurum/ders-programi", label: "Ders programı", needs: ["schedule"] },
  takvim: { href: "/kurum/takvim", label: "Takvim ve yıllık plan" },
  ogrenciler: { href: "/kurum/ogrenciler", label: "Öğrenciler" },
  "donem-dersleri": { href: "/kurum/ogrenciler/donem-dersleri", label: "Dönem dersleri", needs: ["periodCourses"], hiddenBy: ["aolSync"] },
  "aol-aktarimi": { href: "/kurum/ogrenciler/aol-aktarimi", label: "AÖL aktarımı", needs: ["aolSync"] },
  siniflar: { href: "/kurum/siniflar", label: "Sınıflar" },
  personel: { href: "/kurum/personel", label: "Personel" },
  dersler: { href: "/kurum/dersler", label: "Dersler" },
  "birim-dersleri": { href: "/kurum/dersler", label: "Dersler", needs: ["assessments", "schedule"] },
  katalog: { href: "/kurum/dersler?view=catalog", label: "Ders kataloğu" },
  "egitim-yillari": { href: "/kurum/egitim-yillari", label: "Eğitim yılları" },
  mufredat: { href: "/kurum/mufredat", label: "Müfredat" },
  "puan-cetvelleri": { href: "/kurum/puan-cetvelleri", label: "Puan cetvelleri", needs: ["assessments"] },
} satisfies Record<string, { href: string; label: string; needs?: Capability[]; hiddenBy?: Capability[] }>;
export type PageKey = keyof typeof PAGES;

/** Raporlar sayfasının sekmeleri. Devamsızlık raporları ayrı bir adreste, aynı sekme şeridinde. */
export const ANALYSIS_TABS = {
  progress: { label: "Sınıf gelişimi", href: "/kurum/analiz?tab=progress", needs: ["commonExams"] },
  period: { label: "Dönem denemeleri", href: "/kurum/analiz?tab=period", needs: ["periodCourses"] },
  distribution: { label: "Ders dağılımı", href: "/kurum/analiz?tab=distribution", needs: ["readiness"] },
  combined: { label: "Birleştirilmiş karne", href: "/kurum/analiz?tab=combined", needs: ["commonExams"] },
  score: { label: "Başarı skoru", href: "/kurum/analiz?tab=score", needs: ["successScore"] },
  teachers: { label: "Öğretmen ve dersler", href: "/kurum/analiz?tab=teachers", needs: ["commonExams"] },
  plan: { label: "Yıllık plan", href: "/kurum/analiz?tab=plan", needs: ["yearPlan"] },
  attendance: { label: "Devamsızlık raporları", href: "/kurum/raporlar", needs: ["attendance"] },
} satisfies Record<string, { label: string; href: string; needs: Capability[] }>;
export type AnalysisTabKey = keyof typeof ANALYSIS_TABS;

/** Yeni deneme seçenekleri. `period` dönem dersleri, diğerleri ortak deneme yetenekleriyle görünür. */
export const NEW_EXAM_OPTIONS = {
  period: {
    href: "/kurum/denemeler/kisisel", label: "Dönem derslerinden deneme hazırla",
    description: "Ders setlerini seçin. Her öğrenciye kendi dönem derslerinden kitapçık hazırlayın.", needs: ["periodCourses"],
  },
  ready: {
    href: "/kurum/denemeler/yeni?yontem=hazir", label: "Hazır deneme kaydet",
    description: "Elinizdeki denemeyi kaydedin ve cevap anahtarını girin.", needs: ["commonExams"],
  },
  bank: {
    href: "/kurum/denemeler/havuzdan", label: "Soru havuzundan oluştur",
    description: "Soruları seçin. Kitapçık ve cevap anahtarı otomatik hazırlansın.", needs: ["commonExams"],
  },
} satisfies Record<string, { href: string; label: string; description: string; needs: Capability[] }>;
export type NewExamKey = keyof typeof NEW_EXAM_OPTIONS;

/** Bir maddeyi ya da türe özel adıyla birlikte yazmak için: "siniflar" ya da ["siniflar", "Gruplar"]. */
export type Item<K extends string> = K | [K, string];

/** Bir türün deneyimi: menü, rapor sekmeleri, yeni deneme seçenekleri, kurulum adımları ve terimler. */
export type Experience = {
  nav: { title: string; items: Item<PageKey>[] }[];
  analysisTabs: Item<AnalysisTabKey>[];
  /**
   * `types`: yeni deneme formlarında sunulan sınav şablonları (LGS, TYT, AYT, Serbest). Verilmezse hepsi. Kayıtlı bir
   * denemenin türü listede olmasa da düzenlemede korunur.
   */
  newExam: { title: string; options: Item<NewExamKey>[]; commonHeading?: string; types?: string[] };
  /** Kurulum adımları; `needs` / `hiddenBy` ile yeteneğe göre seçilir (ör. AÖL aktarımı açıksa Excel adımı yerine AÖL adımı). */
  setup: (SetupSpec | { spec: SetupSpec; needs?: Capability[]; hiddenBy?: Capability[] })[];
  /** Ekrandaki adlar (kurum türleri planı, 2.6). Kodda tek kavram kalır. */
  labels: { classroom: string; exam: string; term: string };
  /** Yeni eğitim yılında önerilen dönem adları (kurum türleri planı, 2.7); tarihleri birim düzeltir. */
  terms: string[];
  /**
   * Sayfa yardımında ("?" paneli) türe özgü paragraf: `path` yardım konusunun adres kalıbıdır ("/kurum/siniflar").
   * Yalnızca ekranda olanı anlatır; `needs` verilirse yetenek kapalıyken gösterilmez. `video`: bu türdeki işin videosu (TYPE_HELP_VIDEOS).
   */
  help?: { path: string; text: string; needs?: Capability[]; video?: HelpVideo }[];
  /**
   * Okul kayıtlarında kalma ve sorumluluk riski (yıl sonu ortalaması 50'nin altındaki dersler) gösterilir mi. Örgün
   * lisede evet; ortaokulda geçme kuralı farklı olduğundan yalnızca devamsızlık uyarısı gösterilir.
   */
  schoolRisk?: boolean;
  /**
   * Yoklama ekranında "Gelmeyenler: veliye bildir": o gün gelmeyen öğrencinin velisine aynı gün mesaj (kurum türleri
   * planı, 3.2). Ortaokulda evet.
   */
  absenceNotice?: boolean;
  /** Özet'in üstünde dönem akışı paneli (açık lise: dersler → soru setleri → denemeler → hazırlık → resmî sonuç). Dönem dersleri açıksa. */
  periodFlow?: boolean;
  /** Veli raporunun varsayılan sıklığı; kurum yöneticisi Veli raporları sayfasında değiştirir. Verilmezse Haftalık. */
  reportPeriod?: ReportPeriod;
  /** Yönetim panelinde (kurum taşıma) bu türün birimine önerilen hazır şablon; diğer şablonlar da seçilebilir. */
  transferTemplate?: TransferTemplateKey;
};
