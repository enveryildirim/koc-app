import AdminScreen from "./AdminScreen";
import { listInstitutionsForAdmin, requireAdmin } from "@/modules/identity/server";
import { PageHeader } from "@/shared/ui/kurum";
import AdminTabs from "./AdminTabs";
import { EXPERIENCES } from "../kurum/_turler/deneyim";

export const dynamic = "force-dynamic";

export default async function AdminPage() {
  await requireAdmin();
  const { groups, institutions } = await listInstitutionsForAdmin();
  const templates = Object.fromEntries(institutions.map((i) => [i.id, EXPERIENCES[i.type].transferTemplate]));
  return (
    <div className="mx-auto max-w-6xl px-4 py-6 sm:px-6">
      <AdminTabs active="institutions" />
      <PageHeader title="Kurumlar ve hesaplar" sub="Kurum, birim ve kullanıcı hesabı açın. Birimin türünü, yeteneklerini ve üyeliklerini yönetin." />
      <AdminScreen groups={groups} institutions={institutions} templates={templates} />
    </div>
  );
}
