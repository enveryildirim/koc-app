import { api } from "@/shared/http";
import { unauthorized } from "@/shared/errors";
import { getSession } from "@/modules/identity/server";
import { editPersonalQuestion } from "@/modules/question-bank/server";

export const POST = api(async (req) => {
  const session = await getSession();
  if (!session) throw unauthorized();
  return editPersonalQuestion(session, null, await req.json());
});
