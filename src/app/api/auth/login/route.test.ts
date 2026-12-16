import { describe, expect, it, vi } from "vitest";
import { POST } from "./route";

const login = vi.hoisted(() => vi.fn(async () => ({ redirectTo: "/kurum" })));
vi.mock("server-only", () => ({}));
vi.mock("@/modules/identity/server", () => ({ login }));

const post = (ip: string, body: string) =>
  POST(new Request("http://x/api/auth/login", { method: "POST", body, headers: { "x-forwarded-for": ip, "content-type": "application/json" } }), undefined);

describe("POST /api/auth/login", () => {
  it("16 KB'ı aşan gövdeyi okumadan reddeder", async () => {
    const res = await post("198.51.100.1", JSON.stringify({ email: "a".repeat(20_000) + "@example.test", password: "x" }));
    expect(res.status).toBe(413);
    expect(login).not.toHaveBeenCalled();
  });

  it("adres sınırı aşılınca yeni e-postalar için sayaç açmadan durdurur", async () => {
    const ip = "198.51.100.2";
    for (let i = 0; i < 30; i++) expect((await post(ip, JSON.stringify({ email: `k${i}@example.test`, password: "x" }))).status).toBe(200);
    login.mockClear();
    const res = await post(ip, JSON.stringify({ email: "yeni@example.test", password: "x" }));
    expect(res.status).toBe(429);
    expect(login).not.toHaveBeenCalled();
  });

  it("bozuk gövde 400 döner", async () => {
    expect((await post("198.51.100.3", "{")).status).toBe(400);
  });
});

describe("POST /api/auth/login içerik türü", () => {
  it("JSON olmayan gövdeyi (başka sitedeki form) reddeder", async () => {
    login.mockClear();
    const res = await POST(new Request("http://x/api/auth/login", { method: "POST", body: JSON.stringify({ email: "a@b.c", password: "x" }), headers: { "x-forwarded-for": "198.51.100.9", "content-type": "text/plain" } }), undefined);
    expect(res.status).toBe(400);
    expect(login).not.toHaveBeenCalled();
  });
});
