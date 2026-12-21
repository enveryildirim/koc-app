# DersTakip Optik Okuma (OMR) POC — Başlangıç ve Entegrasyon Gereksinimleri

**Son güncelleme:** 18 Aralık 2026  
**Hedef modül:** `src/shared/omr/` (ürün sürümü: `0.16.0`, güncel form sürümü: `FORM_VERSION = 4`)

> Bu belge, DersTakip projesindeki optik form okuma motorunun (`src/shared/omr/`) başarımını artırmak amacıyla **ayrı bir POC (Proof of Concept) projesine** başlayacak geliştirici veya yapay zekâ ajanı için hazırlanmış tek kaynaklı başlangıç ve entegrasyon kılavuzudur.  
> Amaç, POC çalışmasının alakasız bir form/API yapısı üretmesini önlemek ve ortaya çıkan iyileştirmelerin DersTakip'e minimum sürtünmeyle (**drop-in**) entegre edilmesini sağlamaktır.

---

## 1. Amaç ve Kapsam

### Amaç
Gerçek saha koşullarında (telefon kamerası, gölge, perspektif eğimi, kırışık kâğıt, düşük kontrastlı fotokopi, silik/yarım işaretleme, 180 soruluk yoğun formlar ve 12 haneli öğrenci numaraları) optik form okuma doğruluğunu ve dayanıklılığını ölçülebilir biçimde yükseltmek; bunu yaparken mevcut basılı formlarla (v1–v4) ve DersTakip'in mevcut veri/UI sözleşmeleriyle tam uyumu korumaktır.

### Kapsam İçi
- `ImageLike` (RGBA piksel tamponu) + `FormSpec` → `ScanResult` okuma boru hattının tamamı:
  - Sayfa/köşe tespiti ve perspektif düzeltme (`locatePage`),
  - Yön (`ORIENT_MARK`) ve sürüm (`VERSION_*_MARK`) tespiti,
  - Fotoğraf kalite kontrolü ve kullanıcı yönlendirme mesajları (`photoQualityHint`),
  - QR sınav kodu okuma ve doğrulama (`readFormCode`),
  - Kişisel form kimlik şeridi çözme (`idStrip` / `decodeStudentId`),
  - Soru baloncukları, öğrenci numarası gridi ve kitapçık baloncuklarının ölçümü (`scanForm`),
  - Silik/şüpheli kalem izi aday tespiti (`lightMarks`) ve `status` sınıflandırması,
- Sentetik + gerçek saha fotoğraflarından oluşan benchmark veri seti ve ölçüm düzeneği,
- (Yalnızca mevcut A4 v1–v4 form sınırları kanıtlanırsa ayrı fazda) `FORM_VERSION = 5` veya küçük boy form önerisi.

### Kapsam Dışı
- Optik okuyucu cihazların TXT (FMT) dosya içe aktarımı (`TxtImport.tsx`, `modules/exams/reader.ts`),
- Sınav net/puan/madde analizi hesaplamaları (`modules/exams/domain.ts`),
- Yeni veritabanı, backend servisi veya ayrı son kullanıcı web uygulaması yazmak,
- Ayrı soru bazlı değerlendirme/puanlama akışları.

> [!CAUTION]
> **Kritik Entegrasyon Kısıtı (`modules/assessment`):**  
> DersTakip'teki kâğıt puan cetveli tarayıcısı (`src/modules/assessment/scan-image.ts`, `AssessmentScanPrint.tsx`, `AssessmentScan.tsx`) optik sınavlarla aynı sayfa konumlandırma altyapısını kullanır ve `@/shared/omr/page-geometry` ile `@/shared/omr/layout` üzerinden şu dışa aktarımları doğrudan import eder:
> - Fonksiyon ve tipler: `locatePage`, `homography`, `applyH`, `type ImageLike`
> - Sabitler: `PAGE_W`, `PAGE_H`, `MARKERS`, `MARKER_SIZE`, `ORIENT_MARK`, `ORIENT_SIZE`
>
> POC sonucunda `src/shared/omr/` içine geri aktarılacak kod, bu fonksiyon imzalarını, `locatePage` dönüş nesnesini ve A4 marker sabitlerini **kesinlikle bozmamalıdır**.

---

## 2. Mevcut Mimari ve Dosya Haritası

### Uçtan Uca Veri Akışı

```text
[Yazdırma]
FormSvg / buildForm(computeLayout(spec))
  ├─ Genel form (/kurum/denemeler/[id]/form)
  ├─ Kişisel form (/kurum/denemeler/[id]/form?personal=1&class=...)
  ├─ Kitapçık arkası (/kurum/denemeler/[id]/kitapcik?optik=1)
  └─ Açık Lise kişisel deneme (PeriodExamPrint.tsx)
        │
        ▼ (Kâğıt + koyu kurşun kalem)
[Görüntü Alma — Tarayıcı]
ScanCamera.tsx (400 ms'de bir <=720px canlı karede locatePage + photoQualityHint)
  │  veya Dosya Yükle (<input type="file">)
  ▼
OmrScanner.tsx (photoCanvas: en uzun kenarı MAX_PHOTO_DIM = 1800 px'e ölçekler)
  │
  ▼ ImageData + FormSpec (postMessage)
read-photo.worker.ts (Web Worker; başarısız olursa ana iş parçacığında fallback)
  │
  ▼
readPhoto(image, spec) [read-photo.ts]
  ├── 1. locatePage(image)          → binarize + findMarkers + 4 yön homografisi
  ├── 2. photoQualityHint(...)      → hizalama, ölçek (>= 2 px/mm), köşe kontrastı
  ├── 3. readFormCode(...)          → FORM_CODE_QR bölgesini warp et → jsQR → DT1:...
  ├── 4. scanForm(...)              → sürüm kareleri → computeLayout(v) → baloncuk / şerit / kitapçık
  └── 5. hasLightMark(...)          → boş/tek işaretli sorularda silik iz adayları (lightMarks)
        │
        ▼ ScanResult (koordinatlar INPUT image piksel uzayında)
OmrScanner.tsx + ScanReview.tsx
  ├─ Öğretmen "uncertain" / "multiple" soruları ve eşleşmeyen öğrenci/kitapçığı inceler
  └─ PhotoPane: viewBox="0 0 W H" üzerinde marker/baloncuk SVG çizer ve soruya 3x zoom yapar
        │
        ▼ POST JSON (ScanBatch)
Sunucu Kaydı:
  ├─ Normal deneme:   POST /api/org/exams/[id]/scans → saveScannedResults()
  └─ Kişisel deneme:  POST /api/org/exams/personalized/[id]/answers/[studentId] → savePeriodExamScans()
```

### `src/shared/omr/` Dosyaları ve Sorumlulukları

| Dosya | Sorumluluk | POC Tarafı |
|---|---|---|
| `src/shared/omr/layout.ts` | A4 ölçüler, v1–v4 sabitleri, `computeLayout()`, `buildForm()` primitif üretici | Sözleşme (korunur; v5 ancak Faz 2'de) |
| `src/shared/omr/idcode.ts` | Kimlik şeridi (`idStrip`) bit kodlama ve CRC-8 çözme (`encodeStudentId`, `decodeStudentId`) | Sözleşme + okuma dayanıklılığı |
| `src/shared/omr/form-code.ts` | QR sınav kodu biçimi (`DT1:<16 char>:<mode>`) ve sabitleri (`FORM_CODE_MARK`, `FORM_CODE_QR`) | Sözleşme |
| `src/shared/omr/qr.ts` | `qrcode` paketi ile `QrMatrix` ve `examQr(spec)` üretimi | Sözleşme |
| `src/shared/omr/page-geometry.ts` | `binarize`, `findMarkers`, `locatePage`, `homography`, `applyH` | **Ana POC iyileştirme alanı** |
| `src/shared/omr/photo-quality.ts` | `MAX_PHOTO_DIM = 1800`, `pixelGray`, `photoQualityHint` | **Ana POC iyileştirme alanı** |
| `src/shared/omr/scan.ts` | `scanForm` (sürüm tespiti, baloncuk doluluk ölçümü, `idStrip`, numara gridi, kitapçık) | **Ana POC iyileştirme alanı** |
| `src/shared/omr/read-photo.ts` | `readPhoto` orkestrasyonu, `readFormCode` (`jsqr`), `hasLightMark` silik iz tespiti | **Ana POC iyileştirme alanı** |
| `src/shared/omr/read-photo.worker.ts` | Web Worker giriş noktası (`{ image, spec }` → `PhotoReaderReply`) | İnce sarmalayıcı (korunur) |
| `src/shared/omr/session.ts` | `Sheet`, `ScanOutcome`, `scanNumber`, `pendingQuestions`, `reviewIssues` | Sözleşme (korunur) |
| `src/shared/omr/FormSvg.tsx` | `buildForm` çıktısını React SVG olarak render eder | Tüketici (korunur) |
| `src/shared/omr/OmrScanner.tsx` | Sıra yönetimi, canvas küçültme (`1800 px`), Worker çağrısı, toplu kayıt | Tüketici (korunur) |
| `src/shared/omr/ScanCamera.tsx` | Canlı kamera, `400 ms` aralıkla `locatePage` + `photoQualityHint` rehberliği | Tüketici (korunur) |
| `src/shared/omr/ScanReview.tsx` | Fotoğraf + SVG overlay + 3x odaklama + insan doğrulama modalı | Tüketici (korunur) |
| `src/shared/omr/draw.ts` | Tarayıcı canvas üzerinde sentetik form çizici (`renderSampleScan`) | Test/sentetik veri yardımcısı |
| `src/shared/omr/scan.test.ts` | DOM'suz piksel çizici ile uçtan uca Vitest tarama testleri | Zorunlu regresyon testi |
| `src/shared/omr/idcode.test.ts` | Kimlik şeridi birim testleri | Zorunlu regresyon testi |

### Projedeki Tüketiciler (`src/shared/omr/` dışındaki bağlantılar)

| Dosya | Kullanım |
|---|---|
| `src/shared/student-number.ts` | `STUDENT_NO_DIGITS = 12`, `MAX_STUDENT_NO`, `isStudentNo()` (`layout.ts` ve `idcode.ts` kullanır) |
| `src/modules/exams/omr.ts` | `examFormSpec()` ve `examKeys()` (`Exam` → `FormSpec` dönüşümü) |
| `src/modules/exams/form-code.ts` | `examScanCode()`, `periodExamScanCode()`, `periodExamFormSpec()` |
| `src/modules/exams/internal/scan-results.ts` | `saveScannedResults()`, `scanResultVersions()`, `marksToAnswers()` |
| `src/modules/exams/internal/period-exams.ts` | `savePeriodExamScans()`, `FORM_VERSION` kaydı (`ExamPersonalization.formVersion`) |
| `src/app/kurum/denemeler/[id]/_tabs/ScanTab.tsx` | Kurum denemesi optik okutma sekmesi (`OmrScanner`, `FormSvg`) |
| `src/modules/exams/ui/PeriodExamDetail.tsx` | Açık Lise kişisel deneme optik okutma (`OmrScanner`, `scanNumber`) |
| `src/app/kurum/denemeler/[id]/form/page.tsx` | Genel ve kişisel A4 optik form yazdırma (`FormSvg`, `qrMatrix`) |
| `src/app/kurum/denemeler/[id]/kitapcik/page.tsx` & `kitapcik/sinif/page.tsx` | Kitapçık arkasına eklenen optik form yazdırma |
| `src/modules/exams/ui/PeriodExamPrint.tsx` | Açık Lise kişisel dönem denemesi kitapçık + optik yazdırma |
| `src/modules/assessment/scan-image.ts` & `ui/AssessmentScanPrint.tsx` & `ui/AssessmentScan.tsx` | Kâğıt puan cetveli yazdırma/okutma (`locatePage`, `homography`, `applyH`, `PAGE_W`, `PAGE_H`, `MARKERS`, `ORIENT_MARK`) |

---

## 3. Fiziksel Form Sözleşmesi (A4 = 210 × 297 mm)

Tüm koordinat hesaplamalarının **tek doğruluk kaynağı (Single Source of Truth)** `src/shared/omr/layout.ts` içindeki `computeLayout(spec)` ve `buildForm(spec, layout, examQr)` fonksiyonlarıdır. POC kodu koordinatları sabit (hard-coded) kopyalamamalı, her zaman `computeLayout`'u çağırmalıdır.

### Sayfa Boyutu ve Sabit Referans İşaretleri (mm)

| İşaret / Alan | Sabit Adı | Konum / Ölçü (mm) | Açıklama |
|---|---|---|---|
| Sayfa boyutu | `PAGE_W`, `PAGE_H` | `210 × 297` | Standart A4 (kenar boşluğu olmadan basılır) |
| 4 köşe karesi | `MARKERS`, `MARKER_SIZE` | Merkezler: `[14, 14]`, `[196, 14]`, `[196, 283]`, `[14, 283]` · Kenar: `8 × 8` | Sol-üst, sağ-üst, sağ-alt, sol-alt (saat yönü) |
| Yön işareti | `ORIENT_MARK`, `ORIENT_SIZE` | Merkez: `[14, 25]` · Kenar: `4 × 4` | Sol üst köşe karesinin altında; 0/90/180/270° yönü çözer |
| Sürüm 1 işareti | — | Yok | Sürüm işareti boşsa v1 kabul edilir |
| Sürüm 2 işareti | `VERSION_MARK`, `VERSION_SIZE` | Merkez: `[14, 67]` · Kenar: `4 × 4` | Dolu kareyse `version = 2` |
| Sürüm 3 işareti | `VERSION_3_MARK`, `VERSION_SIZE` | Merkez: `[14, 105]` · Kenar: `4 × 4` | Dolu kareyse `version = 3` |
| Sürüm 4 işareti | `VERSION_4_MARK`, `VERSION_SIZE` | Merkez: `[14, 115]` · Kenar: `4 × 4` | Dolu kareyse `version = 4` (öncelik sırası: 4 → 3 → 2 → 1) |
| Sınav kodu işareti | `FORM_CODE_MARK`, `FORM_CODE_MARK_SIZE` | Merkez: `[14, 83]` · Kenar: `4 × 4` | Kâğıtta sınav QR'ı basılı olduğunu bildirir (v2–v4) |
| Sınav kodu QR'ı | `FORM_CODE_QR` | Sol-üst: `x = 130, y = 61` · Kenar: `25 × 25` | İçerik: `DT1:<examCode>:<g\|n\|p>`, hata düzeltme `M` |
| Kişisel profil QR'ı | (`buildForm` içi) | v1: `studentBox` içi `30 × 30` · v2–v4: `x = 166, y = 49, size = 26` | Öğrencinin `/kurum/ogrenciler/[id]` adresi; **okuyucu okumaz** |
| Alt kimlik şeridi | `idStrip`, `ID_CELL` | `y = 283` · Hücre: `2.8 × 2.8` | Yalnızca kişisel formda (`personal`) basılır |

### Kimlik Şeridi (`idStrip`) Kodlaması (`src/shared/omr/idcode.ts`)

Kişisel formlarda öğrenci numarası kodlanmaz; alt kenarda köşe kareleri arasına ikili bit şeridi basılır (`1` bit = `#000` dolu kare, `0` bit = `#d1d5db` kenarlıklı boş kare):

- **Sürüm 1–3 (`LEGACY_ID_BITS = 32`):** `x0 = 36 mm`, `pitch = 4.4 mm`. Yapı: `20 bit numara (0..1048575)` + `4 bit sürüm (= 1)` + `8 bit CRC-8`.
- **Sürüm 4 (`ID_BITS = 53`):** `x0 = 22 mm`, `pitch = 3.2 mm`. Yapı: `41 bit ("1" + digits)` + `4 bit sürüm (= 2)` + `8 bit CRC-8`. Baştaki `"1"` öneki `"004217"` gibi baştaki sıfırları korur ve 1–12 haneli numaraları güvenli 53-bit JS tamsayısı içinde tutar.
- **CRC-8 Parametreleri:** Polinom `0x07` (MSB-first), başlangıç `0`, çıkış `XOR 0xa5` (`32 bit`te 3 bayt, `53 bit`te 6 bayt payload üzerinden hesaplanır). Boş şerit (tüm bitler 0) veya tutmayan sağlama `null` döner.

### Form Sürümleri (v1–v4) ve Modları

> [!NOTE]
> `KROKI.md` içindeki öğrenci numarası bölümünde eski "1–6 hane" ifadesi kalmış olsa da, güncel kaynak kod (`src/shared/student-number.ts` ve `layout.ts` v4) **`STUDENT_NO_DIGITS = 12`** haneye kadar öğrenci numarasını desteklemektedir. POC tüm v1–v4 sürümlerini ve 1–12 haneli numaraları desteklemelidir.

| Sürüm | `ANSWER_TOP` | Numara Hanesi | Numara Grid Düzeni | Kitapçık Konumu | Durum |
|---|---|---|---|---|---|
| **1** | `128 mm` | 6 (`LEGACY_STUDENT_DIGITS`) | Sağda dikey (`x0 = 140, y0 = 60, dx = 6.4, dy = 6.2`) | `x = 50 + k*8, y = 112` | Eski baskı |
| **2** | `98 mm` | 6 | Solda yatay (`x0 = 33, y0 = 57, dx = 5.2, dy = 5`) | `x = 96 + k*7, y = 59` | Eski baskı |
| **3** | `123 mm` | 6 | Solda dikey (`x0 = 26, y0 = 65.5, dx = 6.4, dy = 4.8`) | `x = 96 + k*7, y = 59` | Eski baskı |
| **4** | `123 mm` | **12** (`STUDENT_NO_DIGITS`) | Solda dikey (`x0 = 26, y0 = 65.5, dx = 5.4, dy = 4.8`, kutu `w = 70`) | `x = 96 + k*7, y = 59` | **Varsayılan (`FORM_VERSION`)** |

**Üç form modu (`FormCode` son eki):**
- `"g"` (Genel): Öğrenci numarası kodlama gridi basılır (`studentNumber !== false` ve `!personal`).
- `"n"` (Numarasız genel): `studentNumber === false`; numara gridi basılmaz, öğretmen okutma sonrası listeden seçer.
- `"p"` (Kişisel): `personal` verilidir; numara gridi basılmaz, numara metin + `idStrip` olarak basılır, üst sağda profil QR'ı bulunur.

### Soru, Cevap Alanı ve Görsel Sabitler

- **Soru ve şık sınırları:** `MAX_QUESTIONS = 180`, `CHOICES = ["A", "B", "C", "D", "E"]`. Soru başına `choiceCount` 2–5 arasıdır (Doğru/Yanlış: `2`, LGS ve `PERIOD4`: `4`, TYT/AYT/SERBEST: `5`).
- **Cevap alanı (`layout.ts`):** `AREA_X = 18 mm`, `AREA_W = 174 mm`, `ANSWER_BOTTOM = 274 mm`, `DX = 4.8 mm`, `MAX_ROW_H = 7.4 mm`. Baloncuk yarıçapı `r = min(2.2, rowH * 0.34, DX * 0.4)`. Sütun sayısı ve satır yüksekliği `computeLayout` içinde bölüm başlıklarıyla (`headers`) birlikte dinamik yerleşir; başlık sütunun son satırına düşürülmez.
- **Kitapçık:** `booklets` dizisi 2–4 harf (`A`–`D`) içeriyorsa alan çizilir; tek harf (`["A"]`) varsa alan basılmaz. `markedBooklet` verilmişse ilgili kitapçık baloncuğu baskıda `#000` dolu basılır (`bubble(..., filled = true)`), okuyucu bunu işaretli okur.
- **Renk sözleşmesi:** Saf siyah (`#000`) yalnızca makine işaretlerinde (köşe, yön, sürüm, QR, kimlik şeridi `1` bitleri, `markedBooklet`) kullanılır. Baloncuk kenarlığı `#6b7280` (`0.25 mm`), iç harf açık gri `#c4c8ce`, metin `#1f2937`, yardımcı çizgiler `#9ca3af` / `#f3f4f6`.
- **Geriye dönük uyumluluk:** Yeni bir form sürümü eklenmedikçe v1–v4 baskılarının tamamı okunmaya devam etmelidir. Fiziksel yerleşimde herhangi bir değişiklik gerekirse mevcut sürümlere dokunulmaz; ayrı fazda `FORM_VERSION = 5` önerilir.

---

## 4. Yazılım ve API Sözleşmeleri (Entegrasyon Dikişi)

POC motoru ana projeye entegre edildiğinde dışarıya sunduğu TypeScript tipleri ve fonksiyon imzaları aşağıdaki sözleşmeyle birebir uyumlu olmalıdır.

### Çekirdek Tipler ve Giriş Noktaları

```ts
// src/shared/omr/page-geometry.ts
export type ImageLike = { data: Uint8ClampedArray; width: number; height: number };

export function locatePage(img: ImageLike): {
  dark: Uint8Array;
  markers: [number, number][];
  matrix: number[];
  oriented: boolean;
  rotation: 0 | 90 | 180 | 270;
  sampleSquare: (hh: number[], center: [number, number], half: number) => number;
};

// src/shared/omr/layout.ts
export type FormVersion = 1 | 2 | 3 | 4;
export type FormQuestion = { choiceCount: number };
export type FormSpec = {
  title: string;
  brand: string;
  questions: FormQuestion[];
  examCode?: string;
  sections?: { name: string; count: number }[];
  continuousNumbers?: boolean;
  booklets?: string[];
  personal?: { studentNo: string; name: string; className: string; qr?: { size: number; data: number[] } };
  version?: FormVersion;
  studentNumber?: boolean;
  markedBooklet?: string;
};

// src/shared/omr/scan.ts
export type BubbleState = { x: number; y: number; r: number; fill: number; marked: boolean };

export type QuestionRead = {
  /** İşaretlenen şık indeksleri (0=A, 1=B, 2=C, 3=D, 4=E) */
  marked: number[];
  status: "ok" | "blank" | "multiple" | "uncertain";
  /** Yerel kontrastla görülen, öğretmenin doğrulayacağı silik izler (marked'a eklenmez). */
  lightMarks?: number[];
  bubbles: BubbleState[];
};

export type ScanResult = {
  markers: [number, number][];
  studentNo: string;
  studentBubbles: BubbleState[];
  /** "A" | "B" | "C" | "D" | "" (okunamadı / alan yok) */
  booklet: string;
  rotation: 0 | 90 | 180 | 270;
  oriented: boolean;
  studentSource: "id" | "grid" | "invalid";
  studentIssue: "strip" | "grid" | null;
  questions: QuestionRead[];
  version: FormVersion;
  paperCode?: string;
};

// src/shared/omr/read-photo.ts
export type PhotoReaderReply = { scan: ScanResult } | { error: string };
export function readPhoto(image: ImageLike, spec: FormSpec): ScanResult;
```

> [!IMPORTANT]
> **Piksel Koordinat Uzayı Kuralı:**  
> `ScanResult.markers`, `ScanResult.studentBubbles[].{x, y, r}` ve `ScanResult.questions[].bubbles[].{x, y, r}` alanları **girdi `ImageLike` görüntüsünün orijinal piksel koordinatlarında** (kırpılmamış, döndürülmemiş görüntü üzerinde) döndürülmelidir.  
> `ScanReview.tsx > PhotoPane` bu koordinatları doğrudan `<svg viewBox="0 0 ${image.width} ${image.height}">` üzerinde işaretçi çizmek ve öğretmenin incelediği soruya `3×` odaklanmak için kullanır. Okuma içeride warp edilmiş ara görüntü üzerinde yapılsa bile sonuç koordinatları mutlaka girdi görüntüsü uzayına geri eşlenmelidir (`applyH` veya ters dönüşüm).

### Canlı Kamera Sözleşmesi (`ScanCamera.tsx`)

- Kamera açıkken her `400 ms`'de bir videodan en uzun kenarı `<= 720 px` olan kare alınır ve sırasıyla:
  1. `locatePage(image)`
  2. `photoQualityHint(image, page, 2 * Math.max(width, height) / Math.min(max, MAX_PHOTO_DIM))`
  çağrılır.
- `page.markers` `[x / width, y / height]` oranlarına çevrilerek canlı çerçeve üzerinde 4 yeşil/sarı köşe kılavuzu çizilir.

### İş Kuralları ve Kullanıcıya Yansıyan Hata Davranışı

| Durum | Beklenen Davranış |
|---|---|
| Sınav QR kodu uyuşmuyor (`paper.examCode !== spec.examCode`) | `WRONG_FORM` mesajıyla `Error` fırlatılır (`"Bu form seçili sınava veya güncel soru düzenine ait değil..."`) |
| `FORM_CODE_MARK` dolu ama QR çözülemedi | `"Sınav kodu okunamadı. Kodun tamamı görünecek şekilde tekrar çekin."` hatası fırlatılır |
| `paper` okundu ama `version === 1` | `"Soru düzeni işareti okunamadı. Formun sol kenarını kadraja alıp tekrar çekin."` hatası fırlatılır |
| Eski kodsuz baskı (`paper === null`, mark yok) | `paperCode: undefined` ile okuma sürdürülür |
| Köşe bulunamadı / hizalanamadı / çok küçük / bulanık | Türkçe açıklayıcı `Error` fırlatılır (`OmrScanner` formu `"retry"` durumuna alır) |
| `paper?.mode === "p"` ama `studentSource !== "id"` | Zorla `studentSource = "invalid"`, `studentIssue = "strip"` atanır (QR alanı grid gibi okunmaz) |
| Silik kalem izi (`hasLightMark`) | Yalnızca `lightMarks` alanına yazılır, `marked` dizisine **eklenmez**; `status = "uncertain"` yapılır |
| İnceleme kuyruğu (`pendingQuestions`) | `status === "uncertain"` veya `status === "multiple"` olan sorular `ScanReview` kuyruğuna düşer |
| İstemci numara normalizasyonu (`scanNumber`) | Başındaki sıfırlar atılır (`"004217"` → `"4217"`), rakam dışıysa `""` |

### Sunucu Kayıt Sözleşmesi (Değiştirilmez, Referans)

1. **Normal deneme (`POST /api/org/exams/[id]/scans` → `saveScannedResults`):**
   - İstek gövdesi `ScanBatch`: `{ sheets: [{ key, studentNo, paperStudentNo?, paperCode?, booklet, answers: number[][], replace? }] }` (en fazla `5000` form, en fazla `180` soru, şık indeksi `0..4`).
   - `marksToAnswers`: `[] → " "`, `[k] → LETTERS[k]`, `length > 1 → "*"`.
   - `paperCode` varsa sunucu `examScanCode(exam)` ile eşleşmesini doğrular; uyuşmazsa `status: "form"` döner.
2. **Kişisel dönem denemesi (`POST /api/org/exams/personalized/[id]/answers/[studentId]` → `savePeriodExamScans`):**
   - `paper.mode === "p"` ve `paper.examCode === periodExamScanCode(...)` zorunludur.
   - `booklet === "A"` ve tek seferde `sheets.length === 1` zorunludur.

---

## 5. Çalışma Ortamı ve Teknik Kısıtlar

- **Tamamen tarayıcı içi çalışma:** Okuma işlemi kullanıcının tarayıcısında `read-photo.worker.ts` (Web Worker) içinde çalışır; Worker başlatılamazsa ana iş parçacığına düşer. Girdi görüntüsü `OmrScanner.tsx > photoCanvas` tarafından `MAX_PHOTO_DIM = 1800 px` sınırına indirilir.
- **DOM ve Node bağımsızlığı:** `locatePage`, `scanForm`, `readPhoto`, `computeLayout`, `idcode`, `form-code` ve `photo-quality` dosyaları `window`, `document`, DOM `<canvas>` API'si veya Node yerleşiklerine (`fs`, `crypto` vb.) **bağımlı olmamalıdır**. Hem Web Worker içinde hem Vitest (Node) ortamında aynı şekilde çalışmalıdır.
- **Modül sınırları (ESLint):** `src/shared/` altındaki kod `@/shared/db` (Prisma) ve `src/app/` import edemez.
- **İçerik Güvenliği Politikası (CSP — `next.config.ts`):**
  ```text
  default-src 'self';
  script-src 'self' 'unsafe-inline';   (üretimde 'unsafe-eval' ve 'wasm-unsafe-eval' YOK)
  style-src 'self' 'unsafe-inline';
  img-src 'self' data: blob:;
  worker-src 'self' blob:;
  connect-src 'self';
  ```
  - **Gizlilik / dış ağ yasağı:** Öğrenci sınav formları **kesinlikle** harici bir sunucuya, CDN'e veya üçüncü parti API'ye gönderilemez. Her şey istemci tarafında çevrimdışı/yerel çalışmalıdır.
  - **WASM / Ağır Kütüphane Kısıtı:** POC tercihen **saf TypeScript** (sıfır native/WASM bağımlılığı) ile çözülmelidir. Eğer OpenCV.js / ONNX Runtime Web gibi bir WASM çözümü önerilecekse: (1) self-host edilmeli, (2) bundle boyutu ve ilk yükleme gecikmesi ölçülmeli, (3) `next.config.ts` CSP politikasında `'wasm-unsafe-eval'` gerektireceği için net gerekçe ve alternatifle karşılaştırma sunulmalıdır. *(Emsal: `src/modules/assessment/scan-digits.ts` 5.994 ağırlıklı küçük bir MNIST CNN ağını harici runtime veya WASM olmadan ~60 satır saf TypeScript ile çalıştırmaktadır.)*
- **Teknoloji Yığını ve Üretim Ortamı (`package.json`, `Dockerfile`, `tsconfig.json`):**
  - Next.js `15.5.29` (`output: "standalone"`), React `19.1.0`, TypeScript `^5` (`strict: true`, `target: ES2017`), Vitest `^3.2.7`, `jsqr 1.4.0`, `qrcode ^1.5.4`, `zod ^4.6.7`.
  - Docker imajı (`node:22-bookworm-slim`) içinde Python, native OpenCV veya GPU yoktur. POC deneylerinde prototip veya veri analizi için Python kullanılsa bile **teslim edilecek üretim motoru TypeScript'e taşınabilir olmak zorundadır**.
- **Hedef Performans Bütçesi:**
  - Canlı önizleme (`locatePage`, `<= 720 px`): orta seviye mobilde `<= 100–150 ms` (400 ms'lik tarama döngüsünü kilitlememeli).
  - Tam fotoğraf okuma (`readPhoto`, `<= 1800 px`): mobilde `<= 500–800 ms`, masaüstünde `<= 200 ms`.
  - Bellek: 30–100+ form ardışık tarandığında Web Worker belleği şişmemeli (büyük geçici `TypedArray` tahsisleri yeniden kullanılmalı veya GC'ye bırakılmalı).

---

## 6. Mevcut Algoritmadaki Somut Zayıf Noktalar (POC Odak Alanları)

Kod incelemesinden tespit edilen başlıca teknik darboğazlar şunlardır; POC doğrudan bu maddeleri ölçüp çözmeye odaklanmalıdır:

1. **İkili Eşikleme (`page-geometry.ts > binarize`):**
   - Pencere boyutu yalnızca görüntü genişliğine bağlı (`half = max(8, round(W / 16))`) ve sabit çift eşik (`g < mean * 0.72 && g < 150`) kullanıyor.
   - Çok koyu ortamlarda / sert gölgelerde kağıt beyazı `150` altına düşebiliyor veya silik kurşun kalem tamamen kayboluyor; tersine parlak fotoğrafta harf/çerçeve gürültüsü eşikleniyor.
   - Her çağrıda `Float64Array(W * H)` ve `Float64Array((W+1)*(H+1))` tahsis ediyor (`1800×1800` karede ~52 MB RAM). `Uint8Array` + `Uint32Array` integral görüntüyle bellek yarıdan aza indirilebilir.

2. **Köşe İşareti Bulma (`page-geometry.ts > findMarkers`):**
   - Bağlı bileşenlerin **eksene hizalı bounding box**'ını kullanıyor: `aspect` `0.7..1.4`, `fill >= 0.8`. Kamera 20–45° eğik veya perspektif bozulmalı olduğunda kareler elmas/paralelkenar görünür; eksen kutusunda `fill` `0.5`–`0.65`'e düşer ve kareler reddedilir.
   - `area >= maxArea * 0.4` filtresi: Fotoğraf arka planında (koyu masa, kalemlik, kitap kenarı) köşe karelerinden daha büyük tek bir siyah leke varsa gerçek köşelerin tamamı elenir.
   - Seçim mantığı görüntü köşelerine (`[0,0]`, `[W,0]`, `[W,H]`, `[0,H]`) Öklid uzaklığına dayanır; kenar oranları, dışbükey dörtgen geometrisi, karşı kenar paralelliği veya `ORIENT_MARK` / iç yapı tutarlılığı ile doğrulama yapılmaz.
   - `minArea = W * H * 0.0002`: Uzaktan çekilen ya da eğik fotoğrafta küçük kareler kaçabilir.

3. **Düzlemsel Homografi Kırılganlığı (`homography`):**
   - Yalnızca en dıştaki 4 köşeden tek bir projektif matris kuruluyor.
   - Kâğıt masada hafif bombeli durduğunda, kırıştığında veya telefon geniş açı lens distorsiyonu uyguladığında köşeler doğru bulunsa bile sayfa ortasındaki/altındaki satırlarda (120–180 soru) ve alt kenardaki `idStrip`'te 1–2 mm kayma oluşabiliyor. Kâğıt kenar çizgileri, bölüm kutuları veya sütun çapalarıyla yerel hizalama iyileştirmesi yok.

4. **Baloncuk Ölçümü ve Eşikleme (`scan.ts > measure` ve `read-photo.ts > hasLightMark`):**
   - `measure` ikili `dark` görüntüde `9×9` nearest-neighbor nokta örneklemesi yapıyor (`rr = R * 0.62`), gri tonlama/alt-piksel bilgisini atıyor.
   - Sabit `MARK_T = 0.45` ve `UNSURE_T = 0.25` eşikleri kullanılıyor. Soru satırındaki diğer 3–4 boş baloncukla **göreli karşılaştırma** (adaptive per-question contrast / Z-score) yok.
   - Silinmiş (iz kalmış) baloncuk, fotokopide koyulaşan `#c4c8ce` baskı harfi veya kenara taşan işaretlemelerde hata riski var.
   - `hasLightMark` yalnızca sorulara uygulanıyor; öğrenci numarası gridinde ve kitapçık baloncuklarında silik iz desteği yok.

5. **Kimlik Şeridi Dayanıklılığı (`idcode.ts` & `scan.ts`):**
   - v4'te 53 bit `x0 = 22 mm, pitch = 3.2 mm, ID_CELL = 2.8 mm` ölçülerine sıkışmış durumda (hücreler arası boşluk sadece `0.4 mm`). Hafif bulanıklıkta veya küçük homografi kaymasında bitler birbirine taşabilir.
   - Sadece CRC-8 hata **algılama** var (hata düzeltme / ECC yok); 53 bitten tek biri yanlış okunursa tüm şerit `"invalid"` oluyor. Ayrıca komşu hücre referansıyla yerel eşik uyarlaması yok.

6. **Sınav Kodu QR Okuma (`read-photo.ts > readFormCode`):**
   - `FORM_CODE_QR` (`25 × 25 mm`) alanını `scale = 6` ile nearest-neighbor örnekleyip `jsQR`'a veriyor. Kontrast germe, çift doğrusal (bilinear) örnekleme, farklı eşik/ölçek yeniden denemesi veya küçük kayma telafisi yok. `FORM_CODE_MARK` bulunduğunda QR okunamazsa tüm sayfa reddediliyor.

7. **Kalite İpucu Eksikleri (`photo-quality.ts`):**
   - Yalnızca hizalama, köşe ölçeği (`scale >= 2`) ve köşe kontrastını (`>= 35`) denetliyor. Odak bulanıklığı (Laplacian variance vb.), hareket bulanıklığı veya flaş parlaması doğrudan ölçülmüyor.

8. **Test Kapsamı Boşluğu (`scan.test.ts`):**
   - Mevcut testler `render()` ile çizilmiş tamamen temiz, düz, 0°/180° sentetik görüntüler üzerinde çalışıyor. Perspektif eğimi, gölge gradyanı, buruşuk kâğıt, düşük kontrastlı baskı, gerçek kamera lensi/JPEG sıkıştırması ve kalem çeşitleri test edilmiyor.

> [!TIP]
> **Gelecek Faz Notu (Küçük Boy Formlar):**  
> Proje notlarında (yerel `notes/optik-form-kucuk-boy-2026-12-09.md`) az sorulu denemeler için çeyrek/yarım A4 form ve tek fotoğrafta çoklu form fikirleri tartışılmıştır. Ancak POC'ta **öncelik mevcut A4 (v1–v4) okuma başarımını yükseltmektir**; küçük boy/çoklu form yalnızca Faz 1 tamamlandıktan sonra ayrı değerlendirilebilir.

---

## 7. POC Başlangıç Yapısı, Veri Seti ve Ölçüm

### Ana Projeden Kopyalanacak Çekirdek Dosyalar

Yeni POC deposu açılırken sıfırdan başlamak yerine aşağıdaki **12 dosya** doğrudan ana projeden kopyalanarak hem sözleşme hem baseline (mevcut motor) oluşturulmalıdır:

1. `src/shared/student-number.ts` *(Not: `layout.ts` ve `idcode.ts` `@/shared/student-number` alias'ıyla import eder; POC `tsconfig.json` / `vitest.config.ts` içinde `@/*` eşlenmeli veya yol uyarlanmalıdır.)*
2. `src/shared/omr/layout.ts`
3. `src/shared/omr/idcode.ts`
4. `src/shared/omr/form-code.ts`
5. `src/shared/omr/qr.ts`
6. `src/shared/omr/page-geometry.ts`
7. `src/shared/omr/photo-quality.ts`
8. `src/shared/omr/scan.ts`
9. `src/shared/omr/read-photo.ts`
10. `src/shared/omr/draw.ts`
11. `src/shared/omr/scan.test.ts`
12. `src/shared/omr/idcode.test.ts`

### Önerilen Minimum POC Klasör Yapısı

```text
omr-poc/
├── package.json              # vitest, typescript, jsqr, qrcode, sharp (test görseli yükleme için)
├── tsconfig.json             # strict: true, target: ES2017, paths: { "@/*": ["./src/*"] }
├── src/
│   ├── contracts/            # Ana projeden kopyalanan ve DEĞİŞTİRİLMEYEN sözleşme dosyaları
│   │   ├── student-number.ts
│   │   ├── layout.ts
│   │   ├── form-code.ts
│   │   └── qr.ts
│   ├── baseline/             # Mevcut page-geometry, photo-quality, scan, read-photo kopyası (karşılaştırma için)
│   ├── engine/               # Yeni/geliştirilmiş POC okuyucu (aynı imzalarla)
│   └── tests/                # scan.test.ts, idcode.test.ts + yeni zorlu testler
├── dataset/
│   ├── images/               # Sentetik + anonimleştirilmiş gerçek saha fotoğrafları
│   └── manifest.json         # Her fotoğraf için FormSpec + beklenen ground truth
├── bench/
│   └── run-bench.ts          # baseline vs engine karşılaştırma raporu (doğruluk, hata türleri, p50/p95 ms)
└── viewer/                   # İsteğe bağlı görsel hata ayıklama aracı (tespit edilen köşe/baloncuk/doluluk ısı haritası)
```

### Benchmark Veri Seti Kategorileri (10 Senaryo)

Gerçek saha başarımını ölçmek için en az şu 10 senaryoyu kapsayan görüntüler toplanmalı ve sentetik bozulma üreticisiyle çoğaltılmalıdır:

| # | Kategori | Test Edilen Koşul |
|---|---|---|
| 1 | **Temiz / referans** | Düz ışık, masa üstü, üstten çekim (alt sınır kontrolü) |
| 2 | **Perspektif ve eğim** | 10°–45° kamera açısı, yatay/dikey trapez bozulması |
| 3 | **Yönelim** | 90°, 180°, 270° döndürülmüş çekimler |
| 4 | **Işık ve gölge** | Tek taraftan sert gölge, loş sınıf ışığı, kâğıt parlaması / flaş |
| 5 | **Karmaşık arka plan** | Koyu/desenli masa, çerçeve kenarında kalem/silgi/kitapçık kapağı |
| 6 | **Kâğıt deformasyonu** | Katlanmış, kırışık, köşesi hafif kıvrık veya bombeli duran form |
| 7 | **Baskı / fotokopi kalitesi** | Soluk toner, fazla koyu fotokopi (baloncuk harfi `#c4c8ce` koyulaşmış), hafif ölçek kayması |
| 8 | **İşaretleme çeşitleri** | Tam dolu, yarım dolu, silinmiş kalem izi, taşmalı işaretleme, çok silik işaretleme, tükenmez/kurşun |
| 9 | **Form çeşitliliği** | v1–v4 sürümleri, `20` / `90` (LGS, 4 şık) / `120` (TYT, 5 şık) / `180` soru, `g` / `n` / `p` modları, 12 haneli numara |
| 10 | **Negatif / red senaryoları** | Yanlış sınav QR'ı, köşesi kapalı/kesik form, boş kâğıt, aşırı bulanık çekim (yanlış pozitif olmamalı) |

> [!WARNING]
> **KVKK ve Gizlilik Kuralı:**  
> POC veri setine (`dataset/`) **gerçek öğrencilere ait ad, soyad, okul numarası, T.C. kimlik veya yüz/kimlik içeren fotoğraf kesinlikle eklenmemelidir.** Gerçek kağıt baskısı test edilecekse örnek hayali ad/numara ile basılmış formlar kullanılmalı veya kişisel alanlar maskelenmelidir.

#### Örnek Ground Truth (`manifest.json`) Yapısı

```json
{
  "samples": [
    {
      "id": "tyt-shadow-01",
      "category": "shadow",
      "imagePath": "images/tyt-shadow-01.jpg",
      "spec": {
        "title": "TYT Deneme 1",
        "brand": "Örnek",
        "examCode": "aaaaaaaaaaaaaaaa",
        "booklets": ["A", "B"],
        "sections": [
          { "name": "Türkçe", "count": 40 },
          { "name": "Sosyal Bilimler", "count": 20 },
          { "name": "Temel Matematik", "count": 40 },
          { "name": "Fen Bilimleri", "count": 20 }
        ],
        "questions": []
      },
      "expected": {
        "shouldReject": false,
        "rotation": 0,
        "version": 4,
        "paperCode": "DT1:aaaaaaaaaaaaaaaa:g",
        "studentNo": "000123456789",
        "booklet": "B",
        "answers": [[0], [2], [], [1, 3]]
      }
    }
  ]
}
```
*(Not: `questions` dizisi `sections` toplamı kadar `{ "choiceCount": 4 | 5 }` ile doldurulur; `answers` her soru için beklenen şık indeksleri dizisidir.)*

### Başarı Metrikleri

Optik okumada "bir soruyu hiç okuyamamak" öğretmene kontrol ekranında yakalanır ve kolayca düzeltilir; ancak **yanlış cevabı `"ok"` diye sessizce kaydetmek** öğrencinin sınav sonucunu bozar. Bu yüzden birincil odak **sessiz yanlış oranını sıfıra yaklaştırmaktır**:

| Metrik | Tanım | Hedef |
|---|---|---|
| **Sessiz yanlış oranı (kritik)** | `status === "ok"` verilip ground truth'tan farklı okunan soru oranı + yanlış `studentNo`/`booklet` | **< %0,1** (hedef %0) |
| **Sayfa bulma oranı** | Geçerli fotoğraflarda `readPhoto` hata fırlatmadan okuma yapabilme oranı | **>= %98** |
| **Otomatik soru doğruluğu** | İnceleme gerektirmeden (`ok`/`blank`) doğru okunan soru oranı | **>= %99** |
| **Gereksiz inceleme oranı** | Aslında temiz olduğu hâlde `uncertain` / `multiple` işaretlenen soru oranı | **< %2** |
| **Kimlik ve meta doğruluğu** | `studentNo` (grid + `idStrip`), `booklet` ve `paperCode` tam eşleşme oranı | **>= %99,5** |
| **Negatif red oranı** | Yanlış sınav QR'ı, eksik köşe veya bozuk formun yakalanıp reddedilme oranı | **%100** |
| **Süre (p50 / p95)** | `readPhoto` (≤1800 px) ve `locatePage` (≤720 px) çalışma süresi | Hedef bütçe dahilinde |

### Görsel Hata Ayıklama (`viewer/`)

POC içinde her başarısız örnek için şu katmanları üst üste çizen basit bir HTML/PNG çıktı aracı kurulması önerilir:
- Tespit edilen 4 köşe noktası ve warp sonrası düzeltilmiş A4 önizlemesi,
- `computeLayout` tarafından beklenen baloncuk/şerit konumları vs. gerçek piksel konumları,
- Her baloncuğun ham `fill` (doluluk) skoru, karar eşiği ve `uncertain` / `lightMarks` nedeni.

---

## 8. Aşamalı POC Planı

### Faz 0 — Kurulum ve Baseline Ölçümü
- Çekirdek 12 dosyayı kopyala, mevcut `scan.test.ts` ve `idcode.test.ts` testlerini çalıştır (`vitest`).
- İlk veri setini (sentetik bozulmalı + anonim basılı saha çekimleri) oluştur.
- Mevcut motoru (`baseline`) `bench/run-bench.ts` üzerinden koştur ve başlangıç skorlarını kaydet.

### Faz 1 — Formu Değiştirmeden Algoritma İyileştirmesi (Öncelikli)
Mevcut basılı v1–v4 formlarıyla tam uyumlu kalarak:
1. Bellek dostu adaptif eşikleme (`Uint8Array` / `Uint32Array` veya lokal kontrast haritası).
2. Döndürme ve perspektife dayanıklı köşe karesi tespiti + dörtgen/yön geometrisi doğrulaması.
3. Gerekirse kâğıt içi referanslardan (çerçeve, sütun, işaretçi) ince yerel hizalama / deformasyon telafisi.
4. Gri tonlama tabanlı baloncuk puanlama (satır içi göreli karşılaştırma, yerel merkez araması, silinmiş iz vs. gerçek işaretleme ayrımı) ve silik iz tespitinin (`hasLightMark` benzeri) numara/kitapçık alanlarına genişletilmesi.
5. `readFormCode` için bilinear warp + kontrast ön işleme ile QR okuma kararlılığı; `idStrip` için yerel komşu kontrastlı bit okuma.
6. Odak bulanıklığı ve parlama denetimi eklenmiş `photoQualityHint`.

### Faz 2 (Opsiyonel) — `FORM_VERSION = 5` / Fiziksel Form Önerisi
- Yalnızca Faz 1'de mevcut A4 v4 fiziksel tasarımından kaynaklanan aşılamaz bir sınır kanıtlanırsa (ör. `idStrip` 3.2 mm yoğunluğu, ara hizalama işaretleri eksikliği veya küçük boy form ihtiyacı) yeni sürüm önerisi hazırlanır.
- v5 teklif edilse dahi okuyucu v1–v4 formlarını okumaya devam etmelidir.

---

## 9. Ana Projeye Entegrasyon Kontrol Listesi

POC'ta geliştirilen motor DersTakip deposuna geri taşınmadan önce aşağıdaki her madde doğrulanmalıdır:

- [ ] **Sözleşme uyumu:** `readPhoto(image, spec)` ve `locatePage(img)` imzaları ile `ScanResult` / `QuestionRead` / `BubbleState` alan adları ve tipleri birebir korunuyor.
- [ ] **Koordinat uzayı:** `markers`, `studentBubbles` ve `questions[].bubbles` girdi `ImageLike` piksel uzayında; `ScanReview.tsx > PhotoPane` overlay ve 3× odaklama sorunsuz çalışıyor.
- [ ] **Mevcut testler:** Mevcut `src/shared/omr/scan.test.ts` ve `src/shared/omr/idcode.test.ts` testleri sıfır değişiklikle (veya yalnızca yeni senaryo eklenerek) geçiyor.
- [ ] **Puan cetveli uyumluluğu:** `src/modules/assessment/scan-image.ts` üzerindeki `locatePage`, `homography`, `applyH` ve `layout.ts` sabitleri (`PAGE_W`, `PAGE_H`, `MARKERS`, `MARKER_SIZE`, `ORIENT_MARK`, `ORIENT_SIZE`) kırılmıyor.
- [ ] **Çalışma ortamı:** Tüm okuma kodu Web Worker (`read-photo.worker.ts`) ve Node (Vitest, DOM olmadan) içinde çalışıyor; `shared/db` veya `app/` importu yok.
- [ ] **CSP ve gizlilik:** Harici ağ çağrısı, CDN yüklemesi veya `eval` yok; WASM gerekiyorsa `next.config.ts` CSP etkisi ve bundle boyutu onaylandı.
- [ ] **Bağımlılık ve lisans:** Eklenen npm paketi varsa boyutu küçük, tarayıcı uyumlu ve `Dockerfile` (`standalone`) ile uyumlu.
- [ ] **Benchmark kanıtı:** Baseline vs yeni motor karşılaştırma raporu (sessiz yanlış < %0,1, doğruluk, süre, bellek) hazır.
- [ ] **Ana repo doğrulaması:** Entegrasyon sonrası `npm test`, `npm run lint` ve `npm run build` temiz geçiyor; hem normal deneme (`ScanTab`) hem Açık Lise kişisel deneme (`PeriodExamDetail`) ve puan cetveli (`AssessmentScan`) akışlarında elle duman testi yapılıyor.

---

## 10. Hızlı "Yap / Yapma" Özeti

| Yap | Yapma |
|---|---|
| `computeLayout(spec)` çıktısını koordinat kaynağı olarak kullan | Baloncuk veya kare koordinatlarını POC içinde sabit kodla |
| Çıktı koordinatlarını girdi görüntüsü piksel uzayına geri eşle | Warp edilmiş ara görüntünün piksel koordinatlarını `ScanResult`'a yaz |
| v1–v4 formlarının ve 1–12 haneli öğrenci no'sunun tamamını destekle | Sadece v4 veya sadece 6 haneli numara varsayımıyla çalış |
| Kararsız soruyu `uncertain` / `lightMarks` ile incelemeye düşür | Emin olmadığın baloncukta tahminle `status: "ok"` üret |
| Saf TypeScript ve yerel Web Worker içinde kal | Fotoğrafları sunucuya/API'ye gönder veya `window`/`document` kullan |
| `locatePage`, `homography`, `applyH` ve A4 sabitlerini koru | `modules/assessment/scan-image.ts` paylaşımını unutarak imzaları değiştir |
| Anonimleştirilmiş / sentetik veri setiyle benchmark tut | Gerçek öğrenci kimlik/numara içeren görüntüleri repoya ekle |
