/**
 * Sayfa yardımı ("?" paneli) içeriği. Her konu bir ya da birkaç sayfa adresine bağlıdır.
 * Yazım kuralları: kısa ve işe dönük; düğme ve sekme adları ekrandaki gibi “tırnak” içinde; ekranda olmayan özellik yazılmaz.
 */
export type HelpTask = {
  /** Görev: "Yoklama almak", "Ödev vermek" … */
  title: string;
  /** 2–4 adım, her biri tek cümle. */
  steps: string[];
};

/** "Nasıl yapılır" videosu: public/videolar/<id>.mp4 ve kapak <id>.jpg (video/ projesinde üretilir). */
export type HelpVideo = {
  id: string;
  /** Oynatıcı başlığı: "Yoklama almak" */
  title: string;
  seconds: number;
};

export type HelpTopic = {
  /**
   * Sayfa adresleri. "[id]" tek bir adres parçası yerine geçer: "/kurum/denemeler/[id]".
   * Adres birden çok konuya uyarsa en çok sabit parçası olan seçilir.
   */
  paths: string[];
  /** Panel başlığı: ekrandaki sayfa adı. */
  title: string;
  /** Tek cümle: bu sayfa ne işe yarar. */
  purpose: string;
  /** "Nasıl yapılır": en çok 3 görev. */
  tasks?: HelpTask[];
  /** Sık sorulanlar: en çok 3. */
  faq?: { q: string; a: string }[];
  /** Bu sayfadaki işi adım adım gösteren video (birden çok iş varsa sırayla birkaç video). */
  video?: HelpVideo | HelpVideo[];
  /** İlgili sayfalar: en çok 4. */
  related?: { href: string; label: string }[];
};
