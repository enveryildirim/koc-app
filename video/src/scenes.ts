import type { Box } from "./shots";

/**
 * Ekran sahnelerinin senaryosu. Zamanlar sahne başından saniye.
 * Hedefler "çekim.anahtar" biçimindedir (capture/capture.mjs içindeki shot(…, { anahtar })).
 */
export type Beat = {
  at: number;
  /** Bu anda gösterilecek ekran görüntüsü (kısa geçişle değişir). */
  shot?: string;
  /** Kameranın odaklanacağı hedefler ("all": bütün ekran) ve yakınlık (verilmezse hedefe göre). */
  focus?: string[] | "all";
  zoom?: number;
  /** İmlecin (telefonda parmağın) gideceği hedef; click: varınca tıklar. */
  cursor?: string;
  click?: boolean;
  /** Vurgulanacak hedefler; boş dizi vurguyu kaldırır. */
  highlight?: string[];
};

export type ScreenSceneSpec = {
  id: string;
  device: "desktop" | "phone";
  /** Kimin ekranı: sol üstte küçük etiket. */
  who: string;
  title: string;
  text: string;
  seconds: number;
  beats: Beat[];
};

export const SCREEN_SCENES: ScreenSceneSpec[] = [
  {
    id: "ogretmen",
    device: "phone",
    who: "Öğretmen",
    title: "Yoklama derste, telefondan",
    text: "Öğretmen kendisine gönderilen bağlantıyla girer. Gelmeyen öğrenciye dokunur, kaydeder. Şifre gerekmez.",
    seconds: 11,
    beats: [
      { at: 0, shot: "ogretmen-bugun" },
      { at: 2.0, cursor: "ogretmen-bugun.lesson", click: true },
      { at: 2.3, shot: "ogretmen-ders" },
      { at: 4.0, cursor: "ogretmen-ders.student", click: true },
      { at: 4.2, shot: "ogretmen-ders-isaretli", highlight: ["ogretmen-ders-isaretli.student"] },
      { at: 6.0, cursor: "ogretmen-ders-isaretli.save", click: true, highlight: [] },
      { at: 6.4, shot: "ogretmen-kaydedildi" },
      { at: 6.9, highlight: ["ogretmen-kaydedildi.lesson"] },
    ],
  },
  {
    id: "ozet",
    device: "desktop",
    who: "Yönetici",
    title: "Okulun günü tek ekranda",
    text: "Hangi dersin yoklaması alındı, kim devamsız, hangi ders yıllık plana göre geride: hepsi özet sayfasında.",
    seconds: 11,
    beats: [
      { at: 0, shot: "ozet" },
      { at: 1.2, focus: ["ozet.kpiFirst", "ozet.kpiLast"] },
      { at: 3.6, focus: ["ozet.taken"], zoom: 2.1, highlight: ["ozet.taken"] },
      { at: 6.2, focus: ["ozet.attention", "ozet.absent"], highlight: ["ozet.behind"] },
      { at: 9.4, focus: "all", highlight: [] },
    ],
  },
  {
    id: "odev",
    device: "desktop",
    who: "Ödevler",
    title: "Ödev kontrolü birkaç tıkla",
    text: "Hepsini “Yaptı” işaretleyin, yalnızca yapmayanları değiştirin. Öğrenci ve ders raporları kendiliğinden oluşur.",
    seconds: 10,
    beats: [
      { at: 0, shot: "odev" },
      { at: 1.8, cursor: "odev.all", click: true },
      { at: 2.1, shot: "odev-isaretli" },
      { at: 3.0, focus: ["odev-isaretli.n1", "odev-isaretli.d9"], highlight: ["odev-isaretli.d1", "odev-isaretli.d4", "odev-isaretli.d9"] },
      { at: 6.6, focus: ["odev-isaretli.summary", "odev-isaretli.summaryEnd"], zoom: 2.2, highlight: ["odev-isaretli.summaryEnd"] },
    ],
  },
  {
    id: "deneme",
    device: "desktop",
    who: "Denemeler",
    title: "Deneme sonuçları hemen hazır",
    text: "Sonuçlar girildiği anda sıralama, ortalama net ve ders ders doğru–yanlış dağılımı çıkar. Her öğrenciye karne yazdırılır.",
    seconds: 9,
    beats: [
      { at: 0, shot: "deneme" },
      { at: 1.2, focus: ["deneme.count", "deneme.range"] },
      { at: 4.4, focus: ["deneme.top", "deneme.third"], zoom: 1.5 },
    ],
  },
  {
    id: "takip",
    device: "desktop",
    who: "Haftalık takip",
    title: "Kimin desteğe ihtiyacı var?",
    text: "Devamsızlık, düşen notlar ve yapılmayan ödevler her hafta tek listede. Plandan geri kalan dersler de burada.",
    seconds: 9,
    beats: [
      { at: 0, shot: "takip" },
      { at: 1.2, focus: ["takip.first"], zoom: 1.9, highlight: ["takip.first"] },
      { at: 5.0, focus: ["takip.behind"], zoom: 1.9, highlight: ["takip.behind"] },
    ],
  },
  {
    id: "ogrenci",
    device: "desktop",
    who: "Öğrenci kartı",
    title: "Her öğrencinin başarı skoru",
    text: "Deneme, devam ve ödev tek skorda birleşir. Öğrencinin neden risk altında olduğu açıkça yazılır.",
    seconds: 9,
    beats: [
      { at: 0, shot: "ogrenci" },
      { at: 1.2, focus: ["ogrenci.score"], highlight: ["ogrenci.score"] },
      { at: 6.6, focus: "all", highlight: [] },
    ],
  },
  {
    id: "veli",
    device: "phone",
    who: "Veli",
    title: "Veliye tek bağlantıyla karne",
    text: "Veli uygulama kurmadan devamı, ödevleri ve deneme sonuçlarını telefonundan görür. Haftalık rapor da gönderilebilir.",
    seconds: 8,
    beats: [
      { at: 0, shot: "veli" },
      { at: 2.0, highlight: ["veli.kpiFirst", "veli.kpiLast"] },
    ],
  },
];

/** Odak kutusunu biraz genişletir (kenarlar nefes alsın). */
export const pad = (b: Box, p: number): Box => ({ x: b.x - p, y: b.y - p, w: b.w + 2 * p, h: b.h + 2 * p });
