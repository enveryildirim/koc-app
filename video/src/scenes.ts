import type { Beat, Device } from "./components/Screen";

/**
 * Ekran sahnelerinin senaryosu. Zamanlar sahne başından saniye.
 * Hedefler "çekim.anahtar" biçimindedir (capture/capture.mjs içindeki shot(…, { anahtar })).
 */
export type ScreenSceneSpec = {
  id: string;
  device: Device;
  /** Kimin ekranı: sol üstte küçük etiket. */
  who: string;
  title: string;
  text: string;
  seconds: number;
  beats: Beat[];
};

export const SCREEN_SCENES: ScreenSceneSpec[] = [
  {
    id: "ozet",
    device: "desktop",
    who: "Özet",
    title: "Kurumun bugünü tek ekranda",
    text: "Dersler, yoklama, devam ve ödev oranı, yaklaşan sınavlar. Dikkat isteyen öğrenci nedeniyle birlikte listede.",
    seconds: 10,
    beats: [
      { at: 0, shot: "ozet" },
      { at: 1.2, focus: ["ozet.kpiFirst", "ozet.kpiLast"] },
      { at: 4.0, focus: ["ozet.attention", "ozet.attentionList"], zoom: 1.9, highlight: ["ozet.attentionList"] },
      { at: 7.4, focus: ["ozet.upcoming"], zoom: 1.6, highlight: [] },
    ],
  },
  {
    id: "soru",
    device: "desktop",
    who: "Soru hazırlama",
    title: "Sınav soru havuzundan hazır",
    text: "Sorular kazanıma bağlı durur, öğretmen onayından geçer. Seçilen sorularla kitapçık, cevap anahtarı ve optik form birlikte çıkar.",
    seconds: 11,
    beats: [
      { at: 0, shot: "havuz" },
      { at: 1.0, focus: ["havuz.first"], zoom: 1.9, highlight: ["havuz.outcome"] },
      { at: 3.8, focus: "all", highlight: [] },
      { at: 4.3, cursor: "havuz.fromBank", click: true },
      { at: 5.2, shot: "kitapcik" },
      { at: 5.8, focus: ["kitapcik.sheet", "kitapcik.section"], zoom: 1.5 },
      { at: 8.8, focus: "all", highlight: ["kitapcik.print"] },
    ],
  },
  {
    id: "sonuc",
    device: "desktop",
    who: "Denemeler",
    title: "Sonuç girildiği anda sıralama",
    text: "Optik form telefonla ya da okuyucuyla okunur. Net, sıralama ve ders ders doğru–yanlış dağılımı hemen çıkar.",
    seconds: 7,
    beats: [
      { at: 0, shot: "sonuc" },
      { at: 1.0, focus: ["sonuc.kpiFirst", "sonuc.kpiLast"] },
      { at: 4.0, focus: ["sonuc.top", "sonuc.third"], zoom: 1.5 },
    ],
  },
  {
    id: "takip",
    device: "desktop",
    who: "Takibat",
    title: "Kimin desteğe ihtiyacı var?",
    text: "Devamsızlık, düşen not ve yapılmayan ödev her hafta tek listede. Yoklaması girilmeyen ders öğretmen adıyla görünür.",
    seconds: 8,
    beats: [
      { at: 0, shot: "takip" },
      { at: 1.0, focus: ["takip.first"], zoom: 1.9, highlight: ["takip.first"] },
      { at: 4.6, focus: ["takip.missing"], zoom: 1.8, highlight: ["takip.missing"] },
    ],
  },
  {
    id: "ogrenci",
    device: "desktop",
    who: "Öğrenci kartı",
    title: "Düşüş, nedeniyle birlikte",
    text: "Deneme, ödev ve devam tek başarı skorunda birleşir. Veli karnesi aynı ekrandan WhatsApp ile gider.",
    seconds: 8,
    beats: [
      { at: 0, shot: "ogrenci" },
      { at: 1.0, focus: ["ogrenci.score"], highlight: ["ogrenci.score"] },
      { at: 5.2, focus: "all", highlight: [] },
      { at: 5.6, cursor: "ogrenci.parent", click: true },
      { at: 6.6, highlight: ["ogrenci.parent"] },
    ],
  },
  {
    id: "ortaokul",
    device: "desktop",
    who: "Ortaokul",
    title: "Gelmeyenin velisine aynı gün",
    text: "Yoklama bitince gelmeyenler listelenir. Mesaj hazırdır, tek dokunuşla WhatsApp'tan gider.",
    seconds: 5.5,
    beats: [
      { at: 0, shot: "ortaokul" },
      { at: 0.8, focus: ["ortaokul.notify", "ortaokul.send"], zoom: 1.8 },
      { at: 3.0, cursor: "ortaokul.send", click: true },
      { at: 3.8, highlight: ["ortaokul.send"] },
    ],
  },
  {
    id: "lise",
    device: "desktop",
    who: "Örgün lise",
    title: "Okul devamsızlığında sınır uyarısı",
    text: "Özürsüz 10, toplam 30 gün sınırına yaklaşan öğrenci kendiliğinden işaretlenir.",
    seconds: 5.5,
    beats: [
      { at: 0, shot: "lise" },
      { at: 0.8, focus: ["lise.near", "lise.over"], zoom: 1.4, highlight: ["lise.near", "lise.over"] },
    ],
  },
  {
    id: "acik",
    device: "desktop",
    who: "Açık lise",
    title: "Kim hangi derse hazır",
    text: "Dönem denemesi her öğrenci–ders çiftini hazır, sınırda ya da hazır değil diye ayırır. Resmî sınava kalan gün en üstte.",
    seconds: 5.5,
    beats: [
      { at: 0, shot: "acik" },
      { at: 0.8, focus: ["acik.countdown"], zoom: 2.0, highlight: ["acik.countdown"] },
      { at: 3.0, focus: ["acik.first"], zoom: 1.5, highlight: [] },
    ],
  },
  {
    id: "dahili",
    device: "desktop",
    who: "Dahili ders",
    title: "Ezber çizelgesi",
    text: "Ezberler grup grup işaretlenir: verdi, eksik, veremedi. Teslimi geçen parça gecikmiş olarak izlenir.",
    seconds: 5.5,
    beats: [
      { at: 0, shot: "dahili" },
      { at: 0.8, focus: ["dahili.kpis"], zoom: 1.8, highlight: ["dahili.kpis"] },
      { at: 3.0, focus: ["dahili.first"], zoom: 1.4, highlight: [] },
    ],
  },
  {
    id: "veli",
    device: "phone",
    who: "Veli",
    title: "Veliye tek bağlantıyla karne",
    text: "Veli uygulama indirmez, şifre girmez. Devamı, ödevleri ve deneme sonuçlarını telefonundan görür.",
    seconds: 7,
    beats: [
      { at: 0, shot: "veli" },
      { at: 2.0, highlight: ["veli.kpiFirst", "veli.kpiLast"] },
    ],
  },
];
