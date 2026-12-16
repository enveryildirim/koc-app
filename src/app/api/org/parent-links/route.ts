import { accountOwnerOrThrow, ownerOrThrow, requireCapability } from "@/modules/identity/server";
import { manageParentLinks } from "@/modules/reporting/server";
import { api } from "@/shared/http";

/**
 * Veli karnesi linklerini yönetir.
 * body: { action: "share" | "renew" | "revoke", studentIds: string[] }
 * Öğrenci verisini kurum dışına açan bağlantıyı yalnız kurum yöneticisi oluşturur ve yeniler (veli raporu yeteneği açıksa);
 * etüt mesulü yalnızca iptal edebilir (erişimi daraltır).
 */
export const POST = api(async (req) => {
  const body = await req.json();
  const revoke = !!body && typeof body === "object" && (body as { action?: unknown }).action === "revoke";
  const ownerId = revoke ? await ownerOrThrow() : await accountOwnerOrThrow();
  if (!revoke) await requireCapability(ownerId, "parentReports");
  return { students: await manageParentLinks(ownerId, body) };
});
