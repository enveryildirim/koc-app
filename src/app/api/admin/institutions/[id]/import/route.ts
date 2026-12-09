import { api, readForm, type Params } from "@/shared/http";
import { invalid } from "@/shared/errors";
import { TRANSFER_MAX_MB } from "@/modules/transfer";
import { importInstitution } from "@/modules/transfer/server";
import { adminOrThrow } from "@/modules/identity/server";

/** Kurum paketi yükleme (multipart): file = zip, apply = "1" uygular (yoksa önizleme), yearId = sınıfların ekleneceği eğitim yılı. */
export const POST = api<Params<{ id: string }>>(async (req, ctx) => {
  await adminOrThrow(); // yüzlerce MB'lık gövde okunmadan önce: oturumsuz istek sunucuyu meşgul etmesin
  const form = await readForm(req, TRANSFER_MAX_MB);
  const file = form.get("file");
  if (!(file instanceof File) || !file.size) throw invalid("Paket dosyasını seçin.");
  const bytes = new Uint8Array(await file.arrayBuffer());
  return importInstitution((await ctx.params).id, bytes, { apply: form.get("apply"), yearId: form.get("yearId") });
});
