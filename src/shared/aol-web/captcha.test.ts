import { readFileSync, readdirSync } from "node:fs";
import path from "node:path";
import sharp from "sharp";
import { describe, expect, it } from "vitest";
import { SIZE, classify, decodeModel, glyphs, voteCode, type Model, type ModelFile } from "./captcha-features";
import modelFile from "./captcha-model.json";

const DIR = path.join(process.cwd(), "scripts/aol-captcha/ornekler");
const labels: Record<string, string> = JSON.parse(readFileSync(path.join(DIR, "etiketler.json"), "utf8"));

async function samples() {
  const out: { session: string; code: string; glyphs: Float32Array[] | null }[] = [];
  // glyphs null olanlar ayrı testte yakalanır
  for (const file of readdirSync(DIR).filter((f) => f.endsWith(".jpg")).sort()) {
    const { data, info } = await sharp(path.join(DIR, file)).removeAlpha().raw().toBuffer({ resolveWithObject: true });
    const session = file.slice(1).split("_")[0];
    out.push({ session, code: labels[session], glyphs: glyphs(data, info.width, info.height, info.channels) });
  }
  return out;
}

describe("AÖL güvenlik kodu", () => {
  it("örnek resimlerin hepsinde 4 rakam ayrılır", async () => {
    const all = await samples();
    expect(all.length).toBeGreaterThan(150);
    expect(all.filter((s) => !s.glyphs)).toEqual([]);
  });

  it("görmediği oturumları konum oylamasıyla çözer (oturum dışı doğrulama)", async () => {
    const all = (await samples()).flatMap((s) => (s.glyphs ? [{ ...s, glyphs: s.glyphs }] : []));
    const sessions = [...new Set(all.map((s) => s.session))];
    let solved = 0;
    for (const session of sessions) {
      const model: Model = {
        size: SIZE, k: 3,
        samples: all.filter((s) => s.session !== session).flatMap((s) => s.glyphs.map((vector, i) => ({ digit: s.code[i], vector }))),
      };
      const code = voteCode(all.filter((s) => s.session === session).map((s) => s.glyphs.map((g) => classify(model, g))));
      if (code === labels[session]) solved++;
    }
    // 20 Aralık ölçümü 47/48. Üç giriş denemesiyle pratikte her öğrenci girer
    expect(solved / sessions.length).toBeGreaterThanOrEqual(0.9);
  }, 60_000);

  it("depodaki model dosyası çözülür ve örnekleri tanır", async () => {
    const model = decodeModel(modelFile as ModelFile);
    expect(model.size).toBe(SIZE);
    const s = (await samples()).find((x) => x.session === "9");
    expect(s?.glyphs?.map((g) => classify(model, g)).join("")).toBe(s?.code);
  });

  it("oylama her konumda en çok çıkan rakamı seçer", () => {
    expect(voteCode([["1", "2", "3", "4"], ["7", "2", "3", "4"], ["1", "2", "8", "4"]])).toBe("1234");
    expect(voteCode([])).toBeNull();
  });
});
