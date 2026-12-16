/**
 * support — destek talepleri: kurum hesabı (kurum yöneticisi ya da üye) platform yöneticisine yazar, yazışma talebin içinde sürer.
 * İstemci + sunucu güvenli tanımlar.
 */

export const TICKET_CATEGORIES = { BUG: "Hata", QUESTION: "Soru", REQUEST: "İstek" } as const;
export type TicketCategory = keyof typeof TICKET_CATEGORIES;
export const isTicketCategory = (v: unknown): v is TicketCategory => typeof v === "string" && v in TICKET_CATEGORIES;

/**
 * OPEN: platform yöneticisinin yanıtı bekleniyor; ANSWERED: kurumun yanıtı bekleniyor; CLOSED: kapandı.
 * Kurum tarafı ve yönetici tarafı aynı durumu kendi gözünden adlandırır.
 */
export const TICKET_STATUS = {
  OPEN: { requester: "Destek ekibinde", admin: "Yanıt bekliyor", tone: "text-amber-700 bg-amber-50" },
  ANSWERED: { requester: "Yanıtlandı", admin: "Yanıtlandı", tone: "text-emerald-700 bg-emerald-50" },
  CLOSED: { requester: "Kapandı", admin: "Kapandı", tone: "text-lead bg-mist" },
} as const;
export type TicketStatus = keyof typeof TICKET_STATUS;

/** Yönetici listesinin süzgeçleri (?status=…). */
export const ADMIN_FILTERS = { open: "Yanıt bekleyen", answered: "Yanıtlanan", closed: "Kapanan", all: "Tümü" } as const;
export type AdminFilter = keyof typeof ADMIN_FILTERS;
export const isAdminFilter = (v: unknown): v is AdminFilter => typeof v === "string" && v in ADMIN_FILTERS;

export const SUPPORT_LIMITS = {
  subject: 150,
  body: 5_000,
  /** Mesaj başına ekran görüntüsü sayısı ve tek görselin üst sınırı */
  images: 5,
  imageMB: 5,
  /** Tek isteğin üst sınırı (görseller dahil) */
  requestMB: 30,
};

export type SupportMessageView = {
  id: string;
  body: string;
  fromAdmin: boolean;
  /** Yazanın adı (kurum tarafında yönetici mesajları "Destek ekibi" görünür) */
  author: string;
  createdAt: string;
  images: string[];
};

export type TicketSummary = {
  id: string;
  subject: string;
  category: TicketCategory;
  status: TicketStatus;
  lastMessageAt: string;
  /** Karşı taraftan okunmamış yanıt var mı */
  unread: boolean;
  /** Son mesajın ilk satırı */
  preview: string;
  institution: string;
  requester: string;
};

export type TicketDetail = TicketSummary & {
  page: string;
  createdAt: string;
  requesterEmail: string;
  messages: SupportMessageView[];
};

/**
 * Talep açılan sayfanın adresi: yalnızca site içi yol, sorgu ve parça olmadan. "//alan.com" tarayıcıda başka siteye
 * gider (şemasız adres); ikinci karakter "/" olamaz.
 */
export function cleanPage(v: unknown) {
  const s = typeof v === "string" ? v.trim() : "";
  return /^\/(?!\/)[A-Za-z0-9/_\-ğüşıöçĞÜŞİÖÇ.]{0,199}$/.test(s) && !s.startsWith("/destek") ? s : "";
}
