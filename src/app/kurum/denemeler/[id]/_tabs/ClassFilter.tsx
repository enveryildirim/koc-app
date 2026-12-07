import Link from "next/link";

export default function ClassFilter({ base, tab, classes, classId, extra = "" }: { base: string; tab: string; classes: { id: string; name: string }[]; classId: string; extra?: string }) {
  return (
    <div className="flex flex-wrap gap-1">
      <Link href={`${base}?tab=${tab}${extra}`} className={!classId ? "btn-primary" : "btn-secondary"}>Tümü</Link>
      {classes.map((c) => (
        <Link key={c.id} href={`${base}?tab=${tab}&class=${c.id}${extra}`} className={classId === c.id ? "btn-primary" : "btn-secondary"}>
          {c.name}
        </Link>
      ))}
    </div>
  );
}
