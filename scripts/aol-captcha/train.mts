/**
 * AÖL güvenlik kodu modelini etiketli örneklerden üretir.
 *
 *   npx tsx scripts/aol-captcha/train.mts
 *
 * Örnekler: scripts/aol-captcha/ornekler/s<oturum>_<n>.jpg, etiketler etiketler.json içinde ({ "<oturum>": "1234" }).
 * Bir oturumun bütün resimleri aynı kodu taşır (site kodu oturum boyunca değiştirmez), bu yüzden oturum başına tek etiket yeterli.
 * Yeni örnek: aynı çerez kavanozuyla önce ogrenci_giris.aspx, sonra birkaç kez randomImage.aspx indirilir.
 * Çıktı: src/shared/aol-web/captcha-model.json. Oturum dışı doğrulama sonucu da yazdırılır.
 */
import { readFileSync, readdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import sharp from "sharp";
import { SIZE, classify, encodeModel, glyphs, voteCode, type Model } from "../../src/shared/aol-web/captcha-features.ts";

const DIR = path.join(import.meta.dirname, "ornekler");
const OUT = path.join(import.meta.dirname, "../../src/shared/aol-web/captcha-model.json");
const K = 3;

const labels: Record<string, string> = JSON.parse(readFileSync(path.join(DIR, "etiketler.json"), "utf8"));
const images: { session: string; code: string; glyphs: Float32Array[] }[] = [];
for (const file of readdirSync(DIR).filter((f) => f.endsWith(".jpg")).sort()) {
  const session = file.slice(1).split("_")[0];
  const code = labels[session];
  if (!code) throw new Error(`${file}: etiket yok`);
  const { data, info } = await sharp(path.join(DIR, file)).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  const found = glyphs(data, info.width, info.height, info.channels);
  if (!found) { console.warn(`${file}: 4 rakam ayrılamadı, atlandı`); continue; }
  images.push({ session, code, glyphs: found });
}

const modelOf = (list: typeof images): Model => ({
  size: SIZE, k: K,
  samples: list.flatMap((img) => img.glyphs.map((vector, i) => ({ digit: img.code[i], vector }))),
});

// Oturum dışı doğrulama: her oturum, kendisi hariç diğerlerinden eğitilen modelle çözülür
const sessions = [...new Set(images.map((img) => img.session))];
let solved = 0;
for (const session of sessions) {
  const model = modelOf(images.filter((img) => img.session !== session));
  const own = images.filter((img) => img.session === session);
  const code = voteCode(own.map((img) => img.glyphs.map((g) => classify(model, g))));
  if (code === labels[session]) solved++;
  else console.log(`oturum ${session}: ${code} okundu, doğrusu ${labels[session]}`);
}
console.log(`${images.length} resim, ${sessions.length} oturum. Oturum dışı doğrulama: ${solved}/${sessions.length} oturum çözüldü.`);

writeFileSync(OUT, JSON.stringify(encodeModel(modelOf(images))) + "\n");
console.log(`Model yazıldı: ${path.relative(process.cwd(), OUT)}`);
