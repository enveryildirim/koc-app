import { copyFile, mkdir } from "node:fs/promises";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const resolve = createRequire(import.meta.url).resolve;
const tesseract = resolve("tesseract.js/package.json");
const core = createRequire(tesseract).resolve("tesseract.js-core/package.json");
const target = fileURLToPath(new URL("../public/ocr-assets/", import.meta.url));

await mkdir(target, { recursive: true });
await Promise.all([
  [join(dirname(tesseract), "dist/worker.min.js"), "worker.min.js"],
  [join(dirname(core), "tesseract-core-lstm.wasm.js"), "tesseract-core-lstm.wasm.js"],
  [resolve("@tesseract.js-data/tur/4.0.0_best_int/tur.traineddata.gz"), "tur.traineddata.gz"],
  [join(dirname(tesseract), "LICENSE.md"), "Tesseract.LICENSE.txt"],
  [join(dirname(core), "LICENSE"), "Tesseract-Core.LICENSE.txt"],
].map(([source, name]) => copyFile(source, join(target, name))));
