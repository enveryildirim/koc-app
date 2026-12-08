import { api, type Params } from "@/shared/http";
import { setTicketStatus } from "@/modules/support/server";

/** Talebi kapatma / yeniden açma (platform yöneticisi): { status: "CLOSED" | "OPEN" }. */
export const PATCH = api<Params<{ id: string }>>(async (req, ctx) => setTicketStatus((await ctx.params).id, await req.json(), "admin"));
