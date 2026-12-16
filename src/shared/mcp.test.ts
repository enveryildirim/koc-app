import { describe, expect, it } from "vitest";
import { mcpConnection } from "./mcp";

describe("mcpConnection", () => {
  it("birim adından istemci kimliği ve görünen ad üretir", () => {
    expect(mcpConnection("Örnek Kurum Dahili")).toEqual({ id: "ders-takip-ornek-kurum-dahili", name: "Ders Takip · Örnek Kurum Dahili" });
    expect(mcpConnection("Örnek Açık Lise / Şube-2")).toEqual({ id: "ders-takip-ornek-acik-lise-sube-2", name: "Ders Takip · Örnek Açık Lise / Şube-2" });
  });

  it("adı boş ya da harfsiz birimde ortak kimliği kullanır", () => {
    expect(mcpConnection("  ")).toEqual({ id: "ders-takip", name: "Ders Takip" });
    expect(mcpConnection("—").id).toBe("ders-takip");
  });

  it("kimliği 40 karakterde keser, sonda tire bırakmaz", () => {
    const { id } = mcpConnection("Çok Uzun Bir Birim Adı Ki Sığmasın Diye Yazıldı Gerçekten");
    expect(id.length).toBeLessThanOrEqual("ders-takip-".length + 40);
    expect(id).not.toMatch(/-$/);
  });
});
