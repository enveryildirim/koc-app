import { destroySession } from "@/modules/identity/server";
import { seeOther } from "@/shared/http";

export async function POST() {
  await destroySession();
  return seeOther("/");
}
