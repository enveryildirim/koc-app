import { cache } from "react";
import { prisma } from "@/shared/db";
import { forbidden } from "@/shared/errors";
import { CAPABILITY_LABELS, isInstitutionType, parseFeatures, resolveCapabilities, type Capability, type CapabilitySet, type InstitutionType } from "../institution-types";

export type InstitutionProfile = {
  /** null: atanmamış kayıt (geçiş dönemi), bugünkü gibi çalışır. */
  type: InstitutionType | null;
  group: { id: string; name: string } | null;
  capabilities: CapabilitySet;
};

/** Birimin türü, kurumu ve çözülmüş yetenekleri. İstek başına bir kez okunur (React cache). */
export const institutionProfile = cache(async (ownerId: string): Promise<InstitutionProfile> => {
  const row = await prisma.institution.findUnique({
    where: { id: ownerId },
    select: { type: true, features: true, group: { select: { id: true, name: true } } },
  });
  const type = isInstitutionType(row?.type) ? row.type : null;
  return { type, group: row?.group ?? null, capabilities: resolveCapabilities(type, parseFeatures(row?.features)) };
});

export async function hasCapability(ownerId: string, capability: Capability) {
  return (await institutionProfile(ownerId)).capabilities[capability];
}

/** Kapalı yetenekte yeni kayıt açılmaz: sunucu 403 döner. Var olan kaydı okumak bunun dışındadır. */
export async function requireCapability(ownerId: string, capability: Capability) {
  if (!await hasCapability(ownerId, capability)) throw forbidden(`${CAPABILITY_LABELS[capability].name} bu kurumda kapalı.`);
}
