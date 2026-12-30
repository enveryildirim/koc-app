import type { Metadata } from "next";
import { Instrument_Sans, Lexend, Scheherazade_New } from "next/font/google";
import "./globals.css";
import { Suspense } from "react";
import SiteHeader from "@/shared/ui/SiteHeader";
import { THEME_SCRIPT } from "@/shared/ui/ThemeToggle";
import NavProgress from "@/shared/ui/NavProgress";
import ChromeGate from "@/shared/ui/ChromeGate";
import ErrorMonitor from "@/shared/ui/ErrorMonitor";
import { toClientDsn } from "@/shared/error-tracking";
import pkg from "../../package.json";

const body = Lexend({ subsets: ["latin", "latin-ext"], variable: "--font-body", display: "swap" });
const head = Instrument_Sans({ subsets: ["latin", "latin-ext"], axes: ["wdth"], variable: "--font-head", display: "swap" });
const arabic = Scheherazade_New({ subsets: ["arabic"], weight: ["400", "700"], variable: "--font-arabic", display: "swap" });

export const metadata: Metadata = {
  title: "DersTakip – Kurum için deneme, takip ve soru havuzu",
  description: "Deneme sınavları, optik okuma, karneler, soru havuzu, ödev ve yoklama takibi tek yerde.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  const clientDsn = toClientDsn(process.env.SENTRY_DSN);
  return (
    <html lang="tr" className={`${body.variable} ${head.variable} ${arabic.variable}`} suppressHydrationWarning>
      <head>
        {/* Tema ilk boyamadan önce kurulur (yanıp sönmesin); data-theme bu yüzden sunucu HTML'inden farklıdır. */}
        <script dangerouslySetInnerHTML={{ __html: THEME_SCRIPT }} />
      </head>
      <body className="flex min-h-screen flex-col antialiased">
        {clientDsn && <ErrorMonitor dsn={clientDsn} release={pkg.version} />}
        <Suspense fallback={null}>
          <NavProgress />
        </Suspense>
        {/* Menülü olmayan sayfalar ChromeGate içinde: veli, çözüm, kurum paneli, öğretmen ekranı */}
        <ChromeGate><SiteHeader /></ChromeGate>
        <main className="nav-dim flex-1">{children}</main>
        <ChromeGate>
          <footer className="no-print border-t border-rule py-6 text-center text-sm text-lead">
            DersTakip, {new Date().getFullYear()}
          </footer>
        </ChromeGate>
      </body>
    </html>
  );
}
