"use client";

import AdminInstitutions from "@/modules/identity/ui/AdminInstitutions";
import type { TransferTemplateKey } from "@/modules/transfer";
import InstitutionTransfer from "@/modules/transfer/ui/InstitutionTransfer";

type Props = Omit<Parameters<typeof AdminInstitutions>[0], "renderDetail"> & {
  /** Birimin türüne önerilen hazır şablon (kurum deneyimi, `transferTemplate`), birim kimliğine göre */
  templates: Record<string, TransferTemplateKey | undefined>;
};

/** Yönetim paneli: kurumlar, birimler ve hesaplar (identity) + seçili birimde kurum taşıma (transfer). */
export default function AdminScreen({ templates, ...props }: Props) {
  return <AdminInstitutions {...props} renderDetail={(i) => <InstitutionTransfer key={i.id} institution={i} recommended={templates[i.id]} />} />;
}
