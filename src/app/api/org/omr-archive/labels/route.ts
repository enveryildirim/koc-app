import { ownerOrThrow } from "@/modules/identity/server";
import { api, readJson } from "@/shared/http";
import { labelOmrScans } from "@/shared/omr-archive";

/** Kaydedilen formların son cevaplarını arşivdeki okumalara ekler. Gövde: { items: [{ id, studentNo, booklet, answers }] } */
export const POST = api(async (req) => {
  const ownerId = await ownerOrThrow();
  return labelOmrScans(ownerId, await readJson(req, 2 * 1024 * 1024));
});
