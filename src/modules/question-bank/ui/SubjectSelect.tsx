"use client";
import Link from "next/link";

type Props = { value: string; onChange: (subject: string) => void; subjects: string[] };

/** Ders seçimi: kurumun ders kataloğundan. Kayıtlı ders katalogdakinden farklı yazılmışsa o da seçenek olarak kalır. */
export default function SubjectSelect({ value, onChange, subjects }: Props) {
  if (!subjects.length && !value) {
    return <Link href="/kurum/dersler" className="input block text-brand-700 underline">Önce ders ekleyin</Link>;
  }
  return (
    <select className="input" value={value} onChange={(e) => onChange(e.target.value)}>
      <option value="">Seçin</option>
      {value && !subjects.includes(value) && <option value={value}>{value}</option>}
      {subjects.map((s) => <option key={s} value={s}>{s}</option>)}
    </select>
  );
}
