import { chmod, mkdir, mkdtemp, readFile, rm, writeFile } from "fs/promises";
import { tmpdir } from "os";
import path from "path";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("@/shared/db", () => ({
  prisma: {
    questionSource: {
      findFirst: async ({ where }: { where: { id: string; ownerId: string } }) =>
        where.ownerId === "owner1" ? { id: where.id, ownerId: "owner1", kind: "PDF", files: JSON.stringify([KEY]) } : null,
    },
  },
}));

const KEY = "00000000-0000-4000-8000-000000000000.pdf";
let dir: string;
let runner: typeof import("./auto-detect-runner");

/** Sahte soru bulucu: her çağrıyı sayar; "ok" dosyası yoksa hata koduyla çıkar. */
const runs = async () => (await readFile(path.join(dir, "runs"), "utf8")).length;

beforeAll(async () => {
  dir = await mkdtemp(path.join(tmpdir(), "auto-detect-"));
  const cmd = path.join(dir, "fake-question-crop");
  await writeFile(cmd, `#!/bin/sh\nprintf x >> "${dir}/runs"\n[ -f "${dir}/ok" ] || exit 1\nprintf '{"version":1,"pages":1,"issues":["\\305'\nsleep 0.2\nprintf '\\237"],"questions":[]}'\n`);
  await chmod(cmd, 0o755);
  vi.stubEnv("STORAGE_DIR", dir);
  vi.stubEnv("QUESTION_CROP_CMD", cmd);
  vi.spyOn(console, "error").mockImplementation(() => {});
  await mkdir(path.join(dir, "owner1"));
  await writeFile(path.join(dir, "owner1", KEY), "%PDF-");
  runner = await import("./auto-detect-runner");
});

afterAll(async () => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
  await rm(dir, { recursive: true, force: true });
});

const settled = (state: string) =>
  vi.waitFor(async () => expect((await runner.autoDetectStatus("owner1", "src1")).state).toBe(state), { timeout: 4000, interval: 20 });

describe("soru bulucu: yeniden deneme", () => {
  it("başarısız sonucu kendiliğinden denemez, istenince yeniden çalıştırır; bulunmuş sonucu korur", async () => {
    expect((await runner.autoDetectStatus("owner1", "src1")).state).toBe("running");
    await settled("failed");
    await settled("failed");
    expect(await runs()).toBe(1);

    await expect(runner.retryAutoDetect("baska", "src1")).rejects.toThrow("Kaynak bulunamadı.");
    await writeFile(path.join(dir, "ok"), "");
    expect((await runner.retryAutoDetect("owner1", "src1")).state).toBe("running");
    await settled("done");
    expect(await runs()).toBe(2);
    // Sahte bulucu "ş" harfinin iki baytını ayrı parçalarda yazar
    expect(await runner.autoDetectStatus("owner1", "src1")).toMatchObject({ result: { issues: ["ş"] } });

    expect((await runner.retryAutoDetect("owner1", "src1")).state).toBe("done");
    expect(await runs()).toBe(2);
  });
});
