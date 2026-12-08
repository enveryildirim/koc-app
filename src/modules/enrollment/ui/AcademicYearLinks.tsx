import Link from "next/link";
import { academicYearLabel } from "../academicYear";

export default function AcademicYearLinks({ years, selected, href, all = false }: {
  years: { id: string; year: number }[];
  selected?: string;
  href: (id: string) => string;
  all?: boolean;
}) {
  if (!years.length) return null;
  const choices = [...years.map((y) => ({ id: y.id, label: academicYearLabel(y.year) })), ...(all ? [{ id: "all", label: "Tüm yıllar" }] : [])];
  return (
    <nav aria-label="Eğitim yılı" className="mb-3 flex flex-wrap items-center gap-2">
      {choices.map((choice) => (
        <Link key={choice.id} href={href(choice.id)} aria-current={(selected ?? "all") === choice.id ? "page" : undefined}
          className={(selected ?? "all") === choice.id ? "btn-primary" : "btn-secondary"}>{choice.label}</Link>
      ))}
    </nav>
  );
}
