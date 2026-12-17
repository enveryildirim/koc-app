import { api, readForm, type Params } from "@/shared/http";
import { ownerOrThrow } from "@/modules/identity/server";
import { appendSourceFiles } from "@/modules/question-bank/server";
import { LIMITS } from "@/modules/question-bank";

/** Mevcut resim kaynağına yeni sayfalar ekle (multipart): files[]. */
export const POST = api<Params<{ id: string }>>(async (req, ctx) => {
  const ownerId = await ownerOrThrow();
  const { id } = await ctx.params;
  const form = await readForm(req, LIMITS.requestMB);
  const files = await Promise.all(
    form
      .getAll("files")
      .filter((f): f is File => f instanceof File)
      .map(async (f) => ({ name: f.name, bytes: new Uint8Array(await f.arrayBuffer()) })),
  );
  return appendSourceFiles(ownerId, id, files);
});
