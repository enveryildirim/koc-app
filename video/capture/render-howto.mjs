/**
 * "Nasıl yapılır" videolarını ve kapak görsellerini uygulamanın public/videolar/ klasörüne üretir
 * (yardım panelindeki "Videoyu izle"). Önce: npm run capture:howto.
 *
 *   node capture/render-howto.mjs             # hepsi
 *   node capture/render-howto.mjs yoklama-almak odev-vermek
 *
 * 720p ve yüksek CRF: videolar sessiz, ekran görüntüsü ağırlıklı; dosyalar küçük kalsın.
 */
import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { mkdir } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const out = join(root, "..", "public", "videolar");

// Kimlikler src/howto/specs.ts'den (TS dosyası doğrudan içe aktarılamaz; her video kaydı `id: "..."` ile başlar)
const all = [...readFileSync(join(root, "src/howto/specs.ts"), "utf8").matchAll(/^\s{4}id: "([a-z0-9-]+)"/gm)].map((m) => m[1]);
const ids = process.argv.slice(2);
for (const id of ids) if (!all.includes(id)) throw new Error(`Bilinmeyen video: ${id} (var olanlar: ${all.join(", ")})`);

await mkdir(out, { recursive: true });

function remotion(args) {
  const r = spawnSync("npx", ["remotion", ...args, "--log=error"], { cwd: root, stdio: "inherit" });
  if (r.status !== 0) throw new Error(`remotion ${args.join(" ")} başarısız`);
}

for (const id of ids.length ? ids : all) {
  console.log("—", id);
  remotion(["render", "src/index.ts", id, join(out, `${id}.mp4`), `--scale=${2 / 3}`, "--crf=28", "--codec=h264"]);
  // Kapak: açılış kartı (iş adı ve adım sayısı)
  remotion(["still", "src/index.ts", id, join(out, `${id}.jpg`), "--frame=60", "--scale=0.5", "--image-format=jpeg", "--jpeg-quality=82"]);
}
console.log("Çıktı:", out);
