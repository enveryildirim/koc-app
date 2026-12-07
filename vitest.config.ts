import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

/**
 * Birim testleri: saf fonksiyonlar (puanlama, optik okuma, tarih, istatistik). Veritabanı ve Next.js gerekmez.
 * Saat dilimi bilerek İstanbul'dan farklı tutulur: tarih yardımcıları `TZ`'ye güvenmemeli (shared/date), testler bunu yakalar.
 */
process.env.TZ = "America/New_York";

export default defineConfig({
  resolve: { alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) } },
  test: { include: ["src/**/*.test.ts"], environment: "node" },
});
