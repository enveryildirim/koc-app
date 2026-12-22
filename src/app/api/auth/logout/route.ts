import { destroySession } from "@/modules/identity/server";
import { api, seeOther } from "@/shared/http";

export const POST = api(async () => {
  await destroySession();
  return seeOther("/");
});
