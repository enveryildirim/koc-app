import type { NextConfig } from "next";

const production = process.env.NODE_ENV === "production";

/**
 * İçerik güvenliği politikası (CSP): sayfa yalnızca kendi sitesinden betik, stil, görsel, video ve veri yükleyebilir;
 * başka siteye istek gönderemez, başka bir site sayfayı çerçeveleyemez. Next.js sayfaya satır içi betik (sayfa verisi,
 * tema betiği) koyduğu için `'unsafe-inline'` gerekir; yine de dışarıdan betik yükleme ve veriyi başka siteye taşıma kapanır.
 * blob: ve data: yerel önizleme, PDF okuyucu ve optik okuma işçisi içindir. Geliştirmede hızlı yenileme eval ve websocket ister.
 */
const CSP = [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline'${production ? "" : " 'unsafe-eval'"}`,
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob:",
  "font-src 'self' data:",
  "media-src 'self' blob:",
  "worker-src 'self' blob:",
  `connect-src 'self'${production ? "" : " ws: wss:"}`,
  "frame-src 'self' blob:",
  "frame-ancestors 'self'",
  "object-src 'none'",
  "base-uri 'self'",
].join("; ");

/**
 * Bütün yanıtlara eklenen güvenlik başlıkları. Sayfalar yalnızca kendi sitesinde çerçevelenebilir (önizleme / yazdırma).
 * HSTS yalnızca yayında: tarayıcı siteyi bir yıl boyunca yalnız HTTPS ile açar (alt alan adlarına uygulanmaz).
 */
const SECURITY_HEADERS = [
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "X-Frame-Options", value: "SAMEORIGIN" },
  { key: "Content-Security-Policy", value: CSP },
  ...(production ? [{ key: "Strict-Transport-Security", value: "max-age=31536000" }] : []),
];

const nextConfig: NextConfig = {
  // İkinci bir geliştirme sunucusu (ör. testler için başka port) aynı .next klasörünü paylaşırsa
  // çalışan sunucunun derlemesi bozulur; NEXT_DIST_DIR ile ayrı klasör verilir.
  distDir: process.env.NEXT_DIST_DIR || ".next",
  // Docker imajı için: yalnızca gereken dosyalarla çalışan sunucu (.next/standalone). Bkz. Dockerfile
  output: "standalone",
  // Node Excel okuyucusunun ZIP bağımlılığı, kullanılmayan S3 bağlayıcısını koşullu yükler.
  serverExternalPackages: ["read-excel-file", "@sentry/node"],
  outputFileTracingIncludes: {
    "/*": ["./node_modules/@sentry/server-runtime-injection/**/*"],
  },
  poweredByHeader: false,
  async headers() {
    return [{ source: "/:path*", headers: SECURITY_HEADERS }];
  },
};

export default nextConfig;
