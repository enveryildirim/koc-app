import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";
import { createReadStream, createWriteStream } from "node:fs";
import { appendFile, open, rm, writeFile } from "node:fs/promises";
import { pipeline } from "node:stream/promises";

const format = Buffer.from("YEBAOL01");
const ivLength = 12;
const tagLength = 16;
const headerLength = format.length + ivLength;
const algorithm = "aes-256-gcm";

async function encrypt(input, output, keyFile) {
  const key = randomBytes(32);
  const iv = randomBytes(ivLength);
  const cipher = createCipheriv(algorithm, key, iv, { authTagLength: tagLength });

  await writeFile(keyFile, key.toString("hex") + "\n", { flag: "wx", mode: 0o600 });
  await writeFile(output, Buffer.concat([format, iv]), { flag: "wx", mode: 0o600 });
  try {
    await pipeline(createReadStream(input), cipher, createWriteStream(output, { flags: "a" }));
    await appendFile(output, cipher.getAuthTag());
  } catch (error) {
    await rm(output, { force: true });
    throw error;
  }
}

async function decrypt(input, output) {
  const secret = process.env.YEB_AOL_STARTUP_KEY ?? "";
  if (!/^[0-9a-f]{64}$/i.test(secret)) throw new Error("YEB AOL şifreleme anahtarı eksik veya geçersiz.");
  const archive = await open(input, "r");
  try {
    const { size } = await archive.stat();
    if (size <= headerLength + tagLength) throw new Error("Şifreli paket eksik.");
    const header = Buffer.alloc(headerLength);
    const tag = Buffer.alloc(tagLength);
    const first = await archive.read(header, 0, headerLength, 0);
    const last = await archive.read(tag, 0, tagLength, size - tagLength);
    if (first.bytesRead !== headerLength || last.bytesRead !== tagLength || !header.subarray(0, format.length).equals(format)) {
      throw new Error("Şifreli paket biçimi geçersiz.");
    }

    const decipher = createDecipheriv(algorithm, Buffer.from(secret, "hex"), header.subarray(format.length), { authTagLength: tagLength });
    decipher.setAuthTag(tag);
    await writeFile(output, Buffer.alloc(0), { flag: "wx", mode: 0o600 });
    try {
      await pipeline(archive.createReadStream({ start: headerLength, end: size - tagLength - 1, autoClose: false }), decipher, createWriteStream(output));
    } catch (error) {
      await rm(output, { force: true });
      throw new Error("Şifreli paket doğrulanamadı. Dosyayı ve anahtarı kontrol edin.", { cause: error });
    }
  } finally {
    await archive.close();
  }
}

const [action, input, output, keyFile] = process.argv.slice(2);
try {
  if (action === "encrypt" && input && output && keyFile) await encrypt(input, output, keyFile);
  else if (action === "decrypt" && input && output && !keyFile) await decrypt(input, output);
  else throw new Error("Kullanım: encrypt GİRDİ ÇIKTI ANAHTAR_DOSYASI veya decrypt GİRDİ ÇIKTI");
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
