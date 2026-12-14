import { importPeriodCourses } from "@/modules/enrollment/server";
import { accountOwnerOrThrow } from "@/modules/identity/server";
import { api, readForm } from "@/shared/http";

export const POST = api(async (req) => importPeriodCourses(await accountOwnerOrThrow(), await readForm(req, 6)));
