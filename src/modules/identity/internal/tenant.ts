import { redirect } from "next/navigation";
import { forbidden, unauthorized } from "@/shared/errors";
import { getSession, getUser, requireUser } from "./session";

/** Kurum sayfaları için: giriş zorunlu (kurum hesabı ya da etüt mesulü). Dönen değer kurumun kimliği (ownerId). */
export async function requireOwner() {
  const user = await requireUser();
  return user.id;
}

/** API rotaları için: kurum hesabı ya da etüt mesulü değilse null (öğretmen oturumu dahil). */
export async function apiOwner() {
  const user = await getUser();
  return user?.id ?? null;
}

/** API rotaları için: kurum hesabı ya da etüt mesulü değilse AppError("unauthorized"). `api()` ile birlikte kullanın. */
export async function ownerOrThrow() {
  const id = await apiOwner();
  if (!id) throw unauthorized();
  return id;
}

/**
 * Yalnızca kurum yöneticisi (OWNER); etüt mesulü 403 alır. Yönetim işleri içindir: personel, eğitim yılları, müfredat,
 * kurum ayarları; giriş bağlantıları, yapay zekâ bağlantıları ve hesap açma gibi kalıcı erişim veren işlemler.
 */
export async function accountOwnerOrThrow() {
  const s = await getSession();
  if (!s) throw unauthorized();
  if (!s.account || s.active?.role !== "OWNER") throw forbidden("Bu işlemi yalnızca kurum yöneticisi yapabilir.");
  return s.active.id;
}

/** Sayfalar için: oturum kurum yöneticisinin mi (etüt mesulü değil)? */
export async function isAccountOwner() {
  const s = await getSession();
  return !!s?.account && s.active?.role === "OWNER";
}

/**
 * İşlemi yapan kişi. OWNER: kurum hesabı; MENTOR: etüt mesulü (yönetici yetkisi); TEACHER: öğretmen.
 * Öğretmenin de kullanabildiği rotalar (yoklama, işlenen konu) bunu kullanır ve TEACHER için
 * kaydın o öğretmene ait olduğunu ilgili modül denetler.
 */
export type Actor =
  | { ownerId: string; teacherId: null; role: "OWNER" }
  | { ownerId: string; teacherId: string; role: "MENTOR" | "TEACHER" };

export async function actorOrThrow(): Promise<Actor> {
  const s = await getSession();
  if (!s) throw unauthorized();
  if (s.staff) return { ownerId: s.ownerId, teacherId: s.staff.teacherId, role: s.staff.role };
  if (s.active?.role === "MENTOR" && s.active.teacherId) return { ownerId: s.active.id, teacherId: s.active.teacherId, role: "MENTOR" };
  if (s.active?.role !== "OWNER") throw unauthorized();
  return { ownerId: s.active.id, teacherId: null, role: "OWNER" };
}

/**
 * Kurum yönetimi sayfaları (personel, eğitim yılları, müfredat) için: yalnız kurum yöneticisi.
 * Etüt mesulü panelin özetine döner.
 */
export async function requireManager() {
  const user = await requireUser();
  if (!user.manager) redirect("/kurum");
  return user.id;
}

/**
 * Öğretmen ekranı (/ogretmen) için: öğretmenin kişisel linkiyle girilmiş oturum. Etüt mesulü ve kurum hesabı panele,
 * girişsiz kullanıcı girişe gider.
 */
export async function requireStaff() {
  const s = await getSession();
  if (!s) redirect("/giris");
  if (!s.staff || s.staff.role !== "TEACHER") redirect("/kurum");
  return { ownerId: s.ownerId, ...s.staff };
}
