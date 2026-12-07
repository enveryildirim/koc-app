import { api, created, readForm } from "@/shared/http";
import { ownerOrThrow } from "@/modules/identity/server";
import { createSource } from "@/modules/question-bank/server";
import { LIMITS } from "@/modules/question-bank";

/** Yeni kaynak (multipart): name + files[] (tek PDF ya da resimler). */
export const POST = api(async (req) => {
  const ownerId = await ownerOrThrow();
  const form = await readForm(req, LIMITS.requestMB);
  const files = await Promise.all(
    form.getAll("files").filter((f): f is File => f instanceof File).map(async (f) => ({ name: f.name, bytes: new Uint8Array(await f.arrayBuffer()) })),
  );
  return created(await createSource(ownerId, String(form.get("name") ?? ""), files));
});
