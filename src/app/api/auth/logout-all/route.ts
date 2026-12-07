import { NextResponse } from "next/server";
import { revokeAllSessions } from "@/modules/identity/server";

/** Bütün cihazlardaki oturumları kapatır (çalınan çerez dahil) ve açılış sayfasına döner. */
export async function POST(req: Request) {
  await revokeAllSessions();
  return NextResponse.redirect(new URL("/", req.url), 303);
}
