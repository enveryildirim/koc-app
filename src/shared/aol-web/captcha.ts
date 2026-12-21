import "server-only";
import sharp from "sharp";
import { classify, decodeModel, glyphs, type Model, type ModelFile } from "./captcha-features";
import modelFile from "./captcha-model.json";

let model: Model | null = null;

/** Güvenlik kodu resmindeki 4 rakam (resim başına okuma). Rakamlar ayrılamazsa null. Model `scripts/aol-captcha/train.mts` ile üretilir. */
export async function readCaptchaImage(bytes: Buffer): Promise<string[] | null> {
  const loaded = (model ??= decodeModel(modelFile as ModelFile));
  const { data, info } = await sharp(bytes).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  const found = glyphs(data, info.width, info.height, info.channels);
  return found ? found.map((g) => classify(loaded, g)) : null;
}
