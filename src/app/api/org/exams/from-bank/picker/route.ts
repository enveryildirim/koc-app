import { z } from "zod";
import { ownerOrThrow } from "@/modules/identity/server";
import { bankPickerContents, searchBankPickerItems } from "@/modules/question-bank/server";
import { api } from "@/shared/http";

export const GET = api(async (req) => {
  const ownerId = await ownerOrThrow();
  const params = new URL(req.url).searchParams;
  return {
    ids: await searchBankPickerItems(
      ownerId,
      (params.get("q") ?? "").slice(0, 200),
      (params.get("subject") ?? "").slice(0, 120),
      (params.get("grade") ?? "").slice(0, 120),
    ),
  };
});

const previewInput = z.object({ ids: z.array(z.string().min(1).max(100)).min(1).max(220) });

export const POST = api(async (req) => {
  const ownerId = await ownerOrThrow();
  const { ids } = previewInput.parse(await req.json());
  return { items: await bankPickerContents(ownerId, [...new Set(ids)]) };
});
