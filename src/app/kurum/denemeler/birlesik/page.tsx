import { redirect } from "next/navigation";

type SP = Promise<{ tab?: string; tur?: string; sinav?: string | string[]; sinif?: string }>;

/** Birleştirilmiş raporlar Analiz → Birleştirilmiş karne'ye taşındı; eski bağlantılar oraya gider (seçimler korunur). */
export default async function Page({ searchParams }: { searchParams: SP }) {
  const sp = await searchParams;
  const u = new URLSearchParams({ tab: "birlesik" });
  if (sp.tab === "sinif") u.set("gorunum", "sinif");
  if (sp.tur) u.set("tur", sp.tur);
  if (sp.sinif) u.set("sinif", sp.sinif);
  for (const id of ([] as string[]).concat(sp.sinav ?? [])) u.append("sinav", id);
  redirect(`/kurum/analiz?${u}`);
}
