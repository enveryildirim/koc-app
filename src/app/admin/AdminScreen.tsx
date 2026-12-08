"use client";

import AdminInstitutions from "@/modules/identity/ui/AdminInstitutions";
import InstitutionTransfer from "@/modules/transfer/ui/InstitutionTransfer";

type Institution = Parameters<typeof AdminInstitutions>[0]["institutions"][number];

/** Yönetim paneli: kurumlar ve hesaplar (identity) + seçili kurumda kurum taşıma (transfer). */
export default function AdminScreen({ institutions }: { institutions: Institution[] }) {
  return <AdminInstitutions institutions={institutions} renderDetail={(i) => <InstitutionTransfer institution={i} />} />;
}
