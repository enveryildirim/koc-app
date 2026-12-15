"use client";

import AdminInstitutions from "@/modules/identity/ui/AdminInstitutions";
import InstitutionTransfer from "@/modules/transfer/ui/InstitutionTransfer";

type Props = Omit<Parameters<typeof AdminInstitutions>[0], "renderDetail">;

/** Yönetim paneli: kurumlar, birimler ve hesaplar (identity) + seçili birimde kurum taşıma (transfer). */
export default function AdminScreen(props: Props) {
  return <AdminInstitutions {...props} renderDetail={(i) => <InstitutionTransfer institution={i} />} />;
}
