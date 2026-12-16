import { describe, expect, it } from "vitest";
import { MAX_BUCKETS, clientIp, hit } from "./rateLimit";

const req = (headers: Record<string, string>) => new Request("http://x", { headers });

describe("clientIp", () => {
  it("vekilin eklediği son adresi alır; istemcinin yazdığı sahte adres işe yaramaz", () => {
    expect(clientIp(req({ "x-forwarded-for": "1.1.1.1, 203.0.113.7" }))).toBe("203.0.113.7");
    expect(clientIp(req({ "x-forwarded-for": "203.0.113.7" }))).toBe("203.0.113.7");
  });
  it("başlık yoksa x-real-ip, o da yoksa local", () => {
    expect(clientIp(req({ "x-real-ip": "10.0.0.2" }))).toBe("10.0.0.2");
    expect(clientIp(req({}))).toBe("local");
  });
});

describe("hit", () => {
  it("sınırı aşınca durdurur, pencere bitince sıfırlar", () => {
    const k = "test:" + Math.random();
    expect(hit(k, 2, 1000, 0).ok).toBe(true);
    expect(hit(k, 2, 1000, 1).ok).toBe(true);
    expect(hit(k, 2, 1000, 2)).toEqual({ ok: false, retryAfter: 1 });
    expect(hit(k, 2, 1000, 1001).ok).toBe(true);
  });

  it("sayaç sayısı sınırlı: dolunca en eski açılan sayaç silinir", () => {
    const first = "cap:first:" + Math.random();
    const now = 5_000_000;
    expect(hit(first, 1, 60_000, now).ok).toBe(true);
    expect(hit(first, 1, 60_000, now).ok).toBe(false);
    for (let i = 0; i < MAX_BUCKETS; i++) hit(`cap:${i}`, 1, 60_000, now);
    // Silinen sayaç sıfırdan başlar (bellek sınırsız büyümez)
    expect(hit(first, 1, 60_000, now).ok).toBe(true);
  });
});
