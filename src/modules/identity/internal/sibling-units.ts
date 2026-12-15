import { prisma } from "@/shared/db";
import { forbidden } from "@/shared/errors";
import { isInstitutionType } from "../institution-types";
import { getSession } from "./session";

/**
 * "Başka birimden ekle" kaynakları: etkin birimle aynı kurumdaki, oturumdaki hesabın yöneticisi (OWNER) olduğu diğer
 * birimler. Kişi kopyalanırken iki birim arasında bağ kurulmaz; kaynak birimin listesini yalnızca orada da yönetici
 * olan görür. Kuruma bağlı olmayan birimde ve kişisel linkle girişte liste boştur.
 */
export async function copySourceUnits(ownerId: string) {
  const session = await getSession();
  if (!session?.account) return [];
  const self = await prisma.institution.findUnique({ where: { id: ownerId }, select: { groupId: true } });
  if (!self?.groupId) return [];
  const units = await prisma.institution.findMany({
    where: { groupId: self.groupId, id: { not: ownerId }, memberships: { some: { userId: session.account.id, role: "OWNER" } } },
    orderBy: [{ name: "asc" }, { id: "asc" }],
    select: { id: true, name: true, type: true },
  });
  return units.map((unit) => ({ ...unit, type: isInstitutionType(unit.type) ? unit.type : null }));
}

/** Kaynak birim bu listedeyse kimliğini döndürür; değilse 403. */
export async function requireCopySource(ownerId: string, sourceId: unknown) {
  const unit = (await copySourceUnits(ownerId)).find((u) => u.id === sourceId);
  if (!unit) throw forbidden("Bu birimden kişi eklenemez. Aynı kurumun, yöneticisi olduğunuz bir birimini seçin.");
  return unit.id;
}
