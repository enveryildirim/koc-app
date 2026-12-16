import { usedWithin } from "@/shared/secret-token";

/** Bu kadar gün hiç kullanılmayan giriş linki (girişte ya da linkle açılmış oturumda) geçersiz olur; panelden yenilenir. */
export const ACCESS_LINK_IDLE_DAYS = 90;

/** Link hâlâ geçerli mi: son kullanımdan (hiç kullanılmadıysa oluşturulmasından) bu yana 90 gün geçmemiş. */
export const accessLinkActive = (l: { createdAt: Date; lastUsedAt: Date | null }, now = Date.now()) =>
  usedWithin(l.lastUsedAt ?? l.createdAt, ACCESS_LINK_IDLE_DAYS, now);
