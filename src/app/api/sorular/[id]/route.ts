import { api, type Params } from "@/shared/http";
import { invalid, unauthorized } from "@/shared/errors";
import { getSession } from "@/modules/identity/server";
import { cancelQuestionShare, changeGeneralPublication, editPersonalQuestion, requestQuestionShare, reviewQuestionShare, withdrawPersonalQuestion } from "@/modules/question-bank/server";

export const PATCH = api<Params<{ id: string }>>(async (req, ctx) => {
  const session = await getSession();
  if (!session) throw unauthorized();
  const id = (await ctx.params).id;
  const body = await req.json();
  switch (body.operation) {
    case "edit": return editPersonalQuestion(session, id, body);
    case "request": return requestQuestionShare(session, id, body);
    case "cancelRequest": return cancelQuestionShare(session, id);
    case "withdrawPersonal": return withdrawPersonalQuestion(session, id);
    case "review": return reviewQuestionShare(session, id, body);
    case "publication": return changeGeneralPublication(session, id, body);
    default: throw invalid("Geçerli bir soru işlemi seçin.");
  }
});
