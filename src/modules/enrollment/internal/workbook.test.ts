import { strToU8, zipSync } from "fflate";
import { describe, expect, it } from "vitest";
import { readWorkbookSheet } from "./workbook";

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

  const read = (zip: Uint8Array, limits?: { memoryMB: number; timeoutMs: number }) => readWorkbookSheet(Buffer.from(zip), ["Öğrenciler"], "Sekme yok.", limits);
  const sheet = (body: string) => xml(`<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">${body}</worksheet>`);
  /** Okuma sürerken ana iş parçacığı çalışmaya devam ediyor mu: en uzun duraklama (ms). */
  async function longestPause(work: Promise<unknown>) {
    let last = performance.now(), longest = 0;
    const tick = setInterval(() => { const now = performance.now(); longest = Math.max(longest, now - last); last = now; }, 10);
    await work.finally(() => clearInterval(tick));
    return longest;
  }

  it("10.000 satırlık listeyi okur, fazlasını reddeder", async () => {
    const rows = (n: number) => sheet(`<sheetData>${Array.from({ length: n }, (_, i) => `<row r="${i + 1}">${[..."ABCDEFGHIJ"].map((c) => `<c r="${c}${i + 1}"><v>${i}</v></c>`).join("")}</row>`).join("")}</sheetData>`);
    expect(await read(workbook({ "xl/worksheets/sheet1.xml": rows(10_001) }))).toHaveLength(10_001);
    await expect(read(workbook({ "xl/worksheets/sheet1.xml": rows(10_002) }))).rejects.toMatchObject({ kind: "too_large" });
  }, 30_000);

  it("sekme yoksa ve dosya Excel değilse anlaşılır hata verir", async () => {
    await expect(readWorkbookSheet(Buffer.from(workbook()), ["Başka"], "Sekme yok.")).rejects.toThrow("Sekme yok.");
    await expect(read(strToU8("excel değil"))).rejects.toMatchObject({ kind: "invalid" });
  });

  it("dev alan bildiren sekme, yolu ne olursa olsun yalnız okuyucuyu durdurur", async () => {
    const huge = sheet(`<dimension ref = "A1:XFD1048576"/><sheetData><row r="1"><c r="A1"><v>1</v></c></row></sheetData>`);
    const rels = xml(`<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="sheet1.xml"/></Relationships>`);
    const work = read(workbook({ "xl/sheet1.xml": huge, "xl/_rels/workbook.xml.rels": rels }), { memoryMB: 64, timeoutMs: 15_000 });
    await expect(work).rejects.toMatchObject({ kind: "too_large" });
    expect(await read(workbook())).toEqual([["No", "Ad"], [101, "Ali"]]);
  }, 30_000);

  it("ayrıştırıcıyı kilitleyen dosya süre dolunca kesilir, sunucu bu sırada yanıt verir", async () => {
    const work = read(workbook({ "xl/worksheets/sheet1.xml": strToU8("<a>" + "<".repeat(512 * 1024)) }), { memoryMB: 256, timeoutMs: 1_000 });
    const [pause] = await Promise.all([longestPause(work.catch(() => {})), expect(work).rejects.toMatchObject({ kind: "too_large" })]);
    expect(pause).toBeLessThan(500);
  }, 30_000);

  it("açık boyutunu küçük bildiren parça sunucunun belleğini doldurmaz", async () => {
    const bomb = declareSize(workbook({ "docProps/custom.bin": new Uint8Array(256 * 1024 * 1024) }), "docProps/custom.bin", 16);
    const before = process.memoryUsage().heapUsed;
    await read(bomb, { memoryMB: 64, timeoutMs: 5_000 }).catch((e) => expect(e.kind).toMatch(/too_large|invalid/));
    expect(process.memoryUsage().heapUsed - before).toBeLessThan(100 * 1024 * 1024);
    expect(await read(workbook())).toEqual([["No", "Ad"], [101, "Ali"]]);
  }, 30_000);
});
