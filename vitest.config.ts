import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

/**
 * Birim testleri: saf fonksiyonlar (puanlama, optik okuma, tarih, istatistik). Veritabanı ve Next.js gerekmez.
 * Saat dilimi uygulamanınkiyle aynı tutulur (tarih yardımcıları yerel saate göre çalışır).
 */
process.env.TZ = "Europe/Istanbul";

export default defineConfig({
  resolve: { alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) } },
  test: { include: ["src/**/*.test.ts"], environment: "node" },
});
