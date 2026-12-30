import { accountOwnerOrThrow, requireCapability } from "@/modules/identity/server";
import { removeTermReportLogo, uploadTermReportLogo } from "@/modules/reporting/server";
import { invalid } from "@/shared/errors";
import { api } from "@/shared/http";

/** Karne logosu yükleme / silme (yalnız kurum yöneticisi). */
export const POST = api(async (req) => {
  const ownerId = await accountOwnerOrThrow();
  await requireCapability(ownerId, "parentReports");
  const form = await req.formData();
  const file = form.get("file");
  if (!(file instanceof File)) throw invalid("Logo dosyası seçin.");
  return uploadTermReportLogo(ownerId, file);
});

export const DELETE = api(async () => {
  const ownerId = await accountOwnerOrThrow();
  await requireCapability(ownerId, "parentReports");
  return removeTermReportLogo(ownerId);
});
