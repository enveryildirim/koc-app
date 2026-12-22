import { mkdtemp, mkdir, readdir, readFile, writeFile } from "fs/promises";
import os from "os";
import path from "path";
import { unzipSync, strFromU8 } from "fflate";
import { beforeAll, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

const JPG = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3]);
let dir: string;
let archive: typeof import("./omr-archive");

beforeAll(async () => {
  dir = await mkdtemp(path.join(os.tmpdir(), "omr-archive-"));
  process.env.STORAGE_DIR = dir;
  archive = await import("./omr-archive");
});

function form(meta: object, image: Uint8Array<ArrayBuffer> = JPG) {
  const f = new FormData();
  f.append("image", new Blob([image]));
  f.append("meta", JSON.stringify(meta));
  return f;
}

async function zipEntries(from?: string) {
  const { stream } = await archive.omrArchiveZip(from);
  return unzipSync(new Uint8Array(await new Response(stream).arrayBuffer()));
}

describe("optik arşivi", () => {
  it("görüntüyü ve okuma bilgisini gün klasörüne yazar, kaydedilen sonucu ekler", async () => {
    const { id } = await archive.archiveOmrScan("owner1", form({ context: "/api/org/exams/x/scans", spec: { title: "T" }, scan: { studentNo: "12" } }));
    const [day, uuid] = id.split("/");
    expect(await readdir(path.join(dir, ".omr-archive", day))).toEqual(expect.arrayContaining([`${uuid}.jpg`, `${uuid}.json`]));

    expect(await archive.labelOmrScans("baska", { items: [{ id, studentNo: "12", booklet: "A", answers: [[1]] }] })).toEqual({ labeled: 0 });
    expect(await archive.labelOmrScans("owner1", { items: [{ id, studentNo: "12", booklet: "A", answers: [[1], []] }] })).toEqual({ labeled: 1 });
    const meta = JSON.parse(await readFile(path.join(dir, ".omr-archive", day, `${uuid}.json`), "utf8"));
    expect(meta.final).toMatchObject({ studentNo: "12", booklet: "A", answers: [[1], []] });
    expect(meta.spec).toEqual({ title: "T" });
  });

  it("görüntü olmayan dosyayı reddeder", async () => {
    await expect(archive.archiveOmrScan("owner1", form({}, new TextEncoder().encode("%PDF-1.4")))).rejects.toThrow();
  });

  it("90 günü geçen klasörleri siler, zip'te kalanları verir", async () => {
    await mkdir(path.join(dir, ".omr-archive", "2020-01-01"), { recursive: true });
    await writeFile(path.join(dir, ".omr-archive", "2020-01-01", "x.json"), "{}");
    const entries = await zipEntries();
    expect(Object.keys(entries).some((name) => name.startsWith("2020-01-01"))).toBe(false);
    expect(Object.keys(entries).filter((name) => name.endsWith(".jpg"))).toHaveLength(1);
    expect(strFromU8(entries["BENIOKU.txt"])).toContain("final");
    const summary = await archive.omrArchiveSummary();
    expect(summary).toHaveLength(1);
    expect(summary[0]).toMatchObject({ scans: 1, labeled: 1, failed: 0 });
  });

  it("başlangıç gününden önceki okumaları zip'e koymaz", async () => {
    const entries = await zipEntries("2999-01-01");
    expect(Object.keys(entries)).toEqual(["BENIOKU.txt"]);
    await expect(archive.omrArchiveZip("bozuk")).rejects.toThrow();
  });
});
