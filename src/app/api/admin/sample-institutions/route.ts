import { api, created } from "@/shared/http";
import { createSampleInstitution } from "@/modules/sample/server";

/** Örnek kurum oluşturur (sahte veriyle). body: { name?, addMe? }. Birkaç on saniye sürebilir. */
export const maxDuration = 300;
export const POST = api(async (req) => created(await createSampleInstitution(await req.json().catch(() => ({})))));
