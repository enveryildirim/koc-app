import { strToU8, zipSync } from "fflate";
import { describe, expect, it, vi } from "vitest";
import { readWorkbookSheet } from "./workbook";

/** Excel okuyucusuna verilen arşivler: yüklenen dosya değil, boyutu sınırlanarak açılıp yeniden kurulan arşiv. */
const given = vi.hoisted(() => ({ sizes: [] as number[] }));
vi.mock("read-excel-file/node", async (original) => {
  const actual = await original<typeof import("read-excel-file/node")>();
  return {
    ...actual,
    readSheetNames: (input: Buffer) => { given.sizes.push(input.length); return actual.readSheetNames(input); },
    default: (input: Buffer, options: { sheet: string }) => { given.sizes.push(input.length); return actual.default(input, options); },
  };
});

const xml = (body: string) => strToU8(`<?xml version="1.0" encoding="UTF-8" standalone="yes"?>${body}`);

function workbook(extra: Record<string, Uint8Array> = {}) {
  return zipSync({
    "[Content_Types].xml": xml(`<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/></Types>`),
    "_rels/.rels": xml(`<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>`),
    "xl/workbook.xml": xml(`<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet name="Öğrenciler" sheetId="1" r:id="rId1"/></sheets></workbook>`),
    "xl/_rels/workbook.xml.rels": xml(`<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/></Relationships>`),
    "xl/worksheets/sheet1.xml": xml(`<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetData><row r="1"><c r="A1" t="inlineStr"><is><t>No</t></is></c><c r="B1" t="inlineStr"><is><t>Ad</t></is></c></row><row r="2"><c r="A2"><v>101</v></c><c r="B2" t="inlineStr"><is><t>Ali</t></is></c></row></sheetData></worksheet>`),
    ...extra,
  });
}

/** Arşivde `name` parçasının bildirdiği açık boyutu (yerel başlık ve merkez dizin) `size` yapar. */
function declareSize(zip: Uint8Array, name: string, size: number) {
  const view = new DataView(zip.buffer, zip.byteOffset, zip.byteLength);
  const target = strToU8(name);
  for (let i = 0; i + 46 < zip.length; i++) {
    const signature = view.getUint32(i, true);
    const [sizeAt, nameAt] = signature === 0x04034b50 ? [22, 30] : signature === 0x02014b50 ? [24, 46] : [0, 0];
    if (!sizeAt || view.getUint16(i + (signature === 0x04034b50 ? 26 : 28), true) !== target.length) continue;
    if (target.every((byte, k) => zip[i + nameAt + k] === byte)) view.setUint32(i + sizeAt, size, true);
  }
  return Buffer.from(zip);
}

describe("readWorkbookSheet", () => {
  it("adı verilen sekmeyi satır satır okur", async () => {
    const rows = await readWorkbookSheet(Buffer.from(workbook()), ["Öğrenciler"], "Sekme yok.");
    expect(rows).toEqual([["No", "Ad"], [101, "Ali"]]);
  });

  it("boyutunu küçük bildiren parça Excel okuyucusuna gerçek boyutuyla ulaşmaz", async () => {
    given.sizes.length = 0;
    // 64 MB sıfır ~64 KB'a sıkışır; parça açık boyutunu 16 bayt bildirir (20 MB sınırının çok altında)
    const bomb = declareSize(workbook({ "docProps/custom.bin": new Uint8Array(64 * 1024 * 1024) }), "docProps/custom.bin", 16);
    const rows = await readWorkbookSheet(bomb, ["Öğrenciler"], "Sekme yok.");
    expect(rows).toEqual([["No", "Ad"], [101, "Ali"]]);
    expect(given.sizes.length).toBeGreaterThan(0);
    for (const size of given.sizes) expect(size).toBeLessThan(8 * 1024);
  });
});
