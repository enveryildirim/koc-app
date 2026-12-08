import { strToU8, zipSync } from "fflate";
import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

const { buildPackage, readPackage } = await import("./package");

const PNG = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1, 2, 3]);
const PDF = strToU8("%PDF-1.4 test");
const KEY_PNG = "00000000-0000-4000-8000-000000000001.png";
const KEY_PDF = "00000000-0000-4000-8000-000000000002.pdf";

const manifest = {
  app: "derstakip" as const, format: 1, schema: "20261208130000_individual_exams", exportedAt: "2026-12-08T12:00:00.000Z",
  institution: "Örnek Kurum", parts: ["catalog", "questions"] as ("catalog" | "questions")[],
};

describe("kurum paketi", () => {
  it("yazılan paket aynen okunur", () => {
    const catalog = { subjects: [{ name: "Matematik", code: "MAT", kind: "SCHOOL" }], levels: [] };
    const questions = { sources: [], items: [] };
    const zip = buildPackage(manifest, { catalog, questions }, new Map([[KEY_PNG, PNG], [KEY_PDF, PDF]]));
    const pkg = readPackage(zip);
    expect(pkg.manifest).toEqual(manifest);
    expect(pkg.parts).toEqual({ catalog, questions });
    expect([...pkg.files.keys()].sort()).toEqual([KEY_PNG, KEY_PDF]);
    expect(pkg.files.get(KEY_PNG)).toEqual(PNG);
  });

  it("zip olmayan dosyayı reddeder", () => {
    expect(() => readPackage(strToU8("merhaba"))).toThrow(/paket/);
  });

  it("özet dosyası olmayan zip'i reddeder", () => {
    expect(() => readPackage(zipSync({ "catalog.json": strToU8("{}") }))).toThrow(/manifest/);
  });

  it("beklenmeyen dosya adını reddeder (yol dışına çıkma dahil)", () => {
    const zip = zipSync({ "manifest.json": strToU8(JSON.stringify(manifest)), "../evil.sh": strToU8("x") });
    expect(() => readPackage(zip)).toThrow(/beklenmeyen/);
  });

  it("türü adıyla uyuşmayan dosyayı reddeder", () => {
    const zip = buildPackage({ ...manifest, parts: ["catalog"] }, { catalog: {} }, new Map([[KEY_PNG, PDF]]));
    expect(() => readPackage(zip)).toThrow(/türü/);
  });

  it("özette yazan parça eksikse reddeder", () => {
    const zip = buildPackage(manifest, { catalog: {} }, new Map());
    expect(() => readPackage(zip)).toThrow(/questions\.json eksik/);
  });

  it("başka biçim sürümünü reddeder", () => {
    const zip = buildPackage({ ...manifest, format: 99, parts: ["catalog"] }, { catalog: {} }, new Map());
    expect(() => readPackage(zip)).toThrow(/biçim/);
  });
});
