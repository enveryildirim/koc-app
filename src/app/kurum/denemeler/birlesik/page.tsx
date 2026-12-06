import { redirect } from "next/navigation";

type SP = Promise<{ tab?: string; tur?: string; sinav?: string | string[]; sinif?: string }>;

/** Birleştirilmiş raporlar Analiz → Birleştirilmiş karne'ye taşındı; eski bağlantılar (eski Türkçe parametrelerle) oraya gider, seçimler korunur. */
export default async function Page({ searchParams }: { searchParams: SP }) {
  const sp = await searchParams;
  const u = new URLSearchParams({ tab: "combined" });
  if (sp.tab === "sinif") u.set("view", "class");
  if (sp.tur) u.set("type", sp.tur);
  if (sp.sinif) u.set("class", sp.sinif);
  for (const id of ([] as string[]).concat(sp.sinav ?? [])) u.append("exam", id);
  redirect(`/kurum/analiz?${u}`);
}
