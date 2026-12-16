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
    seconds: 9,
    beats: [
      { at: 0, shot: "ozet" },
      { at: 1.2, focus: ["ozet.kpiFirst", "ozet.kpiLast"] },
      { at: 3.8, focus: ["ozet.attention", "ozet.attentionList"], zoom: 1.9, highlight: ["ozet.attentionList"] },
      { at: 6.8, focus: ["ozet.upcoming"], zoom: 1.6, highlight: [] },
    ],
  },
  {
    id: "takip",
    device: "desktop",
    who: "Takibat",
    title: "Siz fark etmeden önce",
    text: "Devamsızlık, düşen not ve yapılmayan ödev her hafta tek listede. Yoklaması girilmeyen ders öğretmen adıyla görünür.",
    seconds: 7.5,
    beats: [
      { at: 0, shot: "takip" },
      { at: 1.0, focus: ["takip.first"], zoom: 1.9, highlight: ["takip.first"] },
      { at: 4.3, focus: ["takip.missing"], zoom: 1.8, highlight: ["takip.missing"] },
    ],
  },
  {
    id: "odev",
    device: "phone",
    who: "Veri girişi",
    title: "Ödev telefondan işaretlenir",
    text: "Tümü tek dokunuşla \u201cYaptı\u201d olur, yalnız yapmayan ayrıca işaretlenir. Değişiklik anında kaydedilir.",
    seconds: 7,
    beats: [
      { at: 0, shot: "odev" },
      { at: 0.8, focus: ["odev.done", "odev.waiting"], zoom: 1.6 },
      { at: 2.0, cursor: "odev.all", click: true },
      { at: 2.9, shot: "odevIsaretli", focus: "all" },
      { at: 3.6, cursor: "odevIsaretli.missed", click: true },
      { at: 4.6, highlight: ["odevIsaretli.row"] },
    ],
  },
  {
    id: "soru",
    device: "desktop",
    who: "Soru hazırlama",
    title: "Sınav soru havuzundan hazır",
    text: "Sorular kazanıma bağlı durur, öğretmen onayından geçer. MCP desteğiyle yapay zekâ aracınız da havuza soru ekler. Kitapçık, cevap anahtarı ve optik form birlikte çıkar.",
    seconds: 11,
    beats: [
      { at: 0, shot: "havuz" },
      { at: 1.0, focus: ["havuz.first"], zoom: 1.9, highlight: ["havuz.outcome"] },
      { at: 3.4, focus: "all", highlight: ["havuz.mcp"] },
      { at: 5.0, highlight: [] },
      { at: 5.1, cursor: "havuz.fromBank", click: true },
      { at: 6.0, shot: "kitapcik" },
      { at: 6.5, focus: ["kitapcik.sheet", "kitapcik.section"], zoom: 1.5 },
      { at: 9.2, focus: "all", highlight: ["kitapcik.print"] },
    ],
  },
  {
    id: "sonuc",
    device: "desktop",
    who: "Optik okutma",
    title: "Form okunur, sıralama hazır",
    text: "Optik form telefonla ya da okuyucuyla okunur. Net, sıralama ve ders ders doğru–yanlış dağılımı hemen çıkar.",
    seconds: 6.5,
    beats: [
      { at: 0, shot: "sonuc" },
      { at: 1.0, focus: ["sonuc.kpiFirst", "sonuc.kpiLast"] },
      { at: 3.6, focus: ["sonuc.top", "sonuc.third"], zoom: 1.5 },
    ],
  },
  {
    id: "analiz",
    device: "desktop",
    who: "Deneme analizi",
    title: "Kopya şüphesi dakikalar içinde",
    text: "Aynı yanlış şıkları paylaşan öğrenci çiftleri ayrı listede. Konular en zayıftan başlar. Benzerlik tek başına kopyayı kanıtlamaz.",
    seconds: 11,
    beats: [
      { at: 0, shot: "benzerlik" },
      { at: 0.8, focus: ["benzerlik.count", "benzerlik.top"], zoom: 1.12 },
      { at: 2.6, cursor: "benzerlik.first", click: true },
      { at: 3.4, shot: "benzerlikAcik" },
      { at: 3.6, focus: ["benzerlikAcik.first", "benzerlikAcik.table"], zoom: 1.12, highlight: ["benzerlikAcik.table"] },
      { at: 7.0, shot: "konu", focus: "all", highlight: [] },
      { at: 7.8, highlight: ["konu.first"] },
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
    seconds: 5,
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
    id: "rapor",
    device: "desktop",
    who: "Rapor",
    title: "Düşüş, nedeniyle birlikte veliye",
    text: "Deneme, ödev ve devam tek başarı skorunda birleşir. Veli karnesi aynı ekrandan WhatsApp ile gider; düzenli veli bildirimi de bu karneyi kullanır.",
    seconds: 8,
    beats: [
      { at: 0, shot: "ogrenci" },
      { at: 1.0, focus: ["ogrenci.score"], highlight: ["ogrenci.score"] },
      { at: 5.0, focus: "all", highlight: [] },
      { at: 5.4, cursor: "ogrenci.parent", click: true },
      { at: 6.4, highlight: ["ogrenci.parent"] },
    ],
  },
  {
    id: "veli",
    device: "phone",
    who: "Veli",
    title: "Veliye tek bağlantıyla karne",
    text: "Veli uygulama indirmez, şifre girmez. Devamı, ödevleri ve deneme sonuçlarını telefonundan görür.",
    seconds: 6.5,
    beats: [
      { at: 0, shot: "veli" },
      { at: 2.0, highlight: ["veli.kpiFirst", "veli.kpiLast"] },
    ],
  },
];
