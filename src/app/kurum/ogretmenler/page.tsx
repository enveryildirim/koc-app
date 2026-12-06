import { redirect } from "next/navigation";

/** Eski adres: öğretmenler ve etüt mesulleri artık Personel sayfasında. */
export default async function Page({ searchParams }: { searchParams: Promise<{ new?: string }> }) {
  const { new: adding } = await searchParams;
  redirect(adding === "1" ? "/kurum/personel?new=1" : "/kurum/personel");
}
