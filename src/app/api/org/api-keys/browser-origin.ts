import { forbidden } from "@/shared/errors";
import { publicOrigin } from "@/shared/origin";

export async function requireKeyManagementOrigin(req: Request) {
  const origin = req.headers.get("origin");
  const site = req.headers.get("sec-fetch-site");
  if ((site && site !== "same-origin") || (origin && origin !== new URL(await publicOrigin()).origin)) {
    throw forbidden("Anahtarları Ders Takip sayfasından yönetin.");
  }
}
