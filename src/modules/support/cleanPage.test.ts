import { describe, expect, it } from "vitest";
import { cleanPage } from "./index";

describe("cleanPage", () => {
  it("site içi yolu olduğu gibi bırakır", () => {
    expect(cleanPage("/kurum/ogrenciler")).toBe("/kurum/ogrenciler");
    expect(cleanPage(" /kurum/müfredat ")).toBe("/kurum/müfredat");
    expect(cleanPage("/")).toBe("/");
  });

  it("başka siteye giden adresleri reddeder", () => {
    expect(cleanPage("//attacker.example")).toBe("");
    expect(cleanPage("//attacker.example/kurum")).toBe("");
    expect(cleanPage("/\\attacker.example")).toBe("");
    expect(cleanPage("https://attacker.example")).toBe("");
    expect(cleanPage("javascript:alert(1)")).toBe("");
  });

  it("destek sayfalarını, sorguyu ve metin dışı değeri reddeder", () => {
    expect(cleanPage("/destek/yeni")).toBe("");
    expect(cleanPage("/kurum?x=1")).toBe("");
    expect(cleanPage(42)).toBe("");
  });
});
