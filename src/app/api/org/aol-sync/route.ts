import { aolSyncStatus, startAolSync } from "@/modules/enrollment/server";
import { accountOwnerOrThrow, requireCapability } from "@/modules/identity/server";
import { api, created, readForm } from "@/shared/http";

/** Birimin son AÖL aktarımı: ilerleme ve öğrenci satırları (şifresiz). */
export const GET = api(async () => {
  const ownerId = await accountOwnerOrThrow();
  await requireCapability(ownerId, "aolSync");
  return { job: await aolSyncStatus(ownerId) };
});

/** Öğrenci listesiyle (file ya da text) aktarımı başlatır; iş arka planda sürer. */
export const POST = api(async (req) => {
  const ownerId = await accountOwnerOrThrow();
  await requireCapability(ownerId, "aolSync");
  return created(await startAolSync(ownerId, await readForm(req, 3)));
});
