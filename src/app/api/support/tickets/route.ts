import { api, created } from "@/shared/http";
import { createTicket } from "@/modules/support/server";
import { readSupportForm } from "../form";

/** Yeni destek talebi (multipart): subject, category, body, page, images[]. */
export const POST = api(async (req) => {
  const { fields, images } = await readSupportForm(req, "ticket");
  return created(await createTicket(fields, images));
});
