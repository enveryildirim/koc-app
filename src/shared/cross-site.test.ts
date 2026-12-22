import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it, vi } from "vitest";
import { api } from "./http";

vi.mock("server-only", () => ({}));

const APP = join(process.cwd(), "src/app");
const routes = readdirSync(APP, { recursive: true, encoding: "utf8" }).filter((f) => /(^|\/)route\.ts$/.test(f));

describe("api() CSRF denetimi", () => {
  const send = async (method: string, headers: Record<string, string>) => {
    const handler = vi.fn(async () => ({ ok: true }));
    const res = await api(handler)(new Request("http://localhost:3000/api/x", { method, headers: { host: "localhost:3000", ...headers } }), {});
    return { status: res.status, called: handler.mock.calls.length };
  };

  it("başka siteden gelen değiştiren isteği handler'a geçirmez", async () => {
    expect(await send("POST", { "sec-fetch-site": "cross-site" })).toEqual({ status: 403, called: 0 });
    expect(await send("DELETE", { origin: "https://kotu.example" })).toEqual({ status: 403, called: 0 });
  });

  it("aynı siteden gelen isteği ve okumayı geçirir", async () => {
    expect(await send("POST", { "sec-fetch-site": "same-origin" })).toEqual({ status: 200, called: 1 });
    expect(await send("GET", { "sec-fetch-site": "cross-site" })).toEqual({ status: 200, called: 1 });
  });

  it("değiştiren her rota denetimden geçer (MCP hariç)", () => {
    const open = routes
      .filter((f) => !f.startsWith("api/mcp/"))
      .filter((f) => {
        const src = readFileSync(join(APP, f), "utf8");
        const writes = src.match(/export (const|async function|function) (POST|PUT|PATCH|DELETE)\b.*/g) ?? [];
        return writes.some((line) => !/= api[(<]/.test(line)) && !src.includes("crossSiteWrite(req)");
      });
    expect(routes.length).toBeGreaterThan(100);
    expect(open).toEqual([]);
  });

  it("middleware yok: Next.js eşleşen isteklerin gövdesini 10 MB'ta keser", () => {
    expect(existsSync(join(process.cwd(), "src/middleware.ts"))).toBe(false);
  });
});
