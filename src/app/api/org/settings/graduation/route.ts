import { accountOwnerOrThrow, requireCapability } from "@/modules/identity/server";
import { saveGraduationSettings } from "@/modules/reporting/server";
import { api } from "@/shared/http";

/** Açık lise mezuniyet ayarları. body: { required, termMax } */
export const PUT = api(async (req) => {
  const ownerId = await accountOwnerOrThrow();
  await requireCapability(ownerId, "readiness");
  return { settings: await saveGraduationSettings(ownerId, await req.json()) };
});
