import type { Metadata } from "next";
import { getUser } from "@/modules/identity/server";
import { normalizePeriod, parentReportByToken } from "@/modules/reporting/server";
import ParentReport from "@/modules/reporting/ui/parent/ParentReport";
import { experienceFor } from "@/app/kurum/_turler/sunucu";
import PrintButton from "@/shared/ui/PrintButton";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Veli Karnesi", robots: { index: false, follow: false } };

/** `bas` / `bit`: eski paylaşım bağlantıları (velilere gönderilmiş linkler çalışmaya devam eder). */
type SP = Promise<{ from?: string; to?: string; bas?: string; bit?: string }>;

/** Giriş gerektirmeyen veli karnesi. Erişim yalnızca tahmin edilemez paylaşım anahtarıyla. */
export default async function Page({ params, searchParams }: { params: Promise<{ token: string }>; searchParams: SP }) {
  const { token } = await params;
  const sp = await searchParams;
  const { from, to } = normalizePeriod(sp.from ?? sp.bas, sp.to ?? sp.bit);
  const viewer = await getUser();
  const report = await parentReportByToken(token, from, to, viewer?.id ?? null, async (ownerId) => ({ schoolRisk: (await experienceFor(ownerId)).schoolRisk }));
  if (!report) {
    return (
      <div className="mx-auto max-w-md px-4 py-24 text-center">
        <div className="text-4xl">🔒</div>
        <h1 className="mt-3 text-xl font-bold">Bağlantı geçersiz</h1>
        <p className="mt-2 text-sm text-lead">Bu karne bağlantısı hatalı ya da kurum tarafından iptal edilmiş. Güncel bağlantı için kurumla iletişime geçin.</p>
      </div>
    );
  }

  return (
    <div className="px-2 py-6 sm:px-4">
      <div className="no-print mx-auto mb-3 flex max-w-[210mm] justify-end">
        <PrintButton label="Yazdır / PDF olarak kaydet" />
      </div>
      <ParentReport r={report} />
    </div>
  );
}
