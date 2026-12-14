import { periodExamImage } from "@/modules/exams/server";
import { ownerOrThrow } from "@/modules/identity/server";
import { api, type Params } from "@/shared/http";

export const GET = api<Params<{ id: string; itemId: string }>>(async (_req, { params }) => {
  const ownerId = await ownerOrThrow();
  const { id, itemId } = await params;
  const image = await periodExamImage(ownerId, id, itemId);
  return new Response(new Uint8Array(image.data), { headers: { "Content-Type": image.mime, "Cache-Control": "private, no-cache" } });
});
