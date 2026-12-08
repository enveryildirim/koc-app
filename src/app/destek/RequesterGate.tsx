import { redirect } from "next/navigation";
import { getSession } from "@/modules/identity/server";
import { supportRequester } from "@/modules/support/server";
import { Empty, PageHeader } from "@/shared/ui/kurum";

/**
 * Destek sayfalarının girişi: oturum yoksa giriş sayfasına yollar; hesabı olmayan (kişisel giriş linkiyle gelen)
 * ya da hiçbir kurumda etkin olmayan kullanıcıya açıklama gösterir (null döner).
 */
export async function requesterOrNotice() {
  if (!(await getSession())) redirect("/giris");
  return supportRequester();
}

export function NoRequester() {
  return (
    <div className="mx-auto max-w-6xl px-4 py-6 sm:px-6">
      <PageHeader title="Destek" />
      <Empty>Destek talebi bir kuruma bağlı hesapla açılır. Kişisel giriş linkiyle girdiyseniz sorununuzu kurum yöneticinize iletin.</Empty>
    </div>
  );
}
