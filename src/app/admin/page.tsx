import AdminScreen from "./AdminScreen";
import { listInstitutionsForAdmin, requireAdmin } from "@/modules/identity/server";
import { PageHeader } from "@/shared/ui/kurum";
import { listSampleInstitutions } from "@/modules/sample/server";
import SampleInstitutions from "@/modules/sample/ui/SampleInstitutions";
import AdminTabs from "./AdminTabs";

export const dynamic = "force-dynamic";

export default async function AdminPage() {
  await requireAdmin();
  const [institutions, samples] = await Promise.all([listInstitutionsForAdmin(), listSampleInstitutions()]);
  return (
    <div className="mx-auto max-w-6xl px-4 py-6 sm:px-6">
      <AdminTabs active="institutions" />
      <PageHeader title="Kurumlar ve hesaplar" sub="Kurum ve kullanıcı hesabı açın. Kurum üyeliklerini ve rollerini yönetin." />
      <AdminScreen institutions={institutions} />
      <SampleInstitutions samples={samples} />
    </div>
  );
}
