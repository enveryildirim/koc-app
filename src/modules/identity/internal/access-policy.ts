import { usedWithin } from "@/shared/secret-token";

/** Bu kadar gün hiç kullanılmayan giriş linki (girişte ya da linkle açılmış oturumda) geçersiz olur; panelden yenilenir. */
export const ACCESS_LINK_IDLE_DAYS = 90;

/** Link hâlâ geçerli mi: son kullanımdan (hiç kullanılmadıysa oluşturulmasından) bu yana 90 gün geçmemiş. */
export const accessLinkActive = (l: { createdAt: Date; lastUsedAt: Date | null }, now = Date.now()) =>
  usedWithin(l.lastUsedAt ?? l.createdAt, ACCESS_LINK_IDLE_DAYS, now);

/** Girişten sonra açılan sayfa. */
export const landingOf = (admin: boolean, role?: string) =>
  admin ? "/admin" : role === "OWNER" || role === "MENTOR" ? "/kurum" : "/sorular";

/** Hesabın şifresini başka bir birimin daveti mi belirledi (o birimin yöneticisi şifreyi biliyor olabilir). */
export const passwordSetElsewhere = (user: { passwordUnitId: string | null }, institutionId: string) =>
  !!user.passwordUnitId && user.passwordUnitId !== institutionId;

export const PASSWORD_ELSEWHERE =
  "Bu hesabın şifresi başka bir birimde belirlenmiş. Platform yöneticisi kişiye şifre bağlantısı versin; kişi yeni şifresini belirleyince hesap buraya bağlanabilir.";
