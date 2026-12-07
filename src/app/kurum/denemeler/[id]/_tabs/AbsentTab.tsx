import Link from "next/link";
import { examAbsentees } from "@/modules/exams/server";
import { Empty, th, td } from "@/shared/ui/kurum";
import ExportButton from "@/shared/ui/ExportButton";
import ClassFilter from "./ClassFilter";
import type { ClassOption } from "./types";

/* -------------------------------- Girmeyenler -------------------------------- */
export default async function AbsentTab({ ownerId, id, base, fileBase, classes, classId }: { ownerId: string; id: string; base: string; fileBase: string; classes: ClassOption[]; classId: string }) {
  const { expected, missing, scope } = await examAbsentees(ownerId, id, classId || undefined);
  return (
    <>
      <div className="no-print mb-4 flex flex-wrap items-center gap-2">
        <ClassFilter base={base} tab="absent" classes={classes} classId={classId} />
        <ExportButton
          fileName={`${fileBase} - girmeyenler`}
          headers={["No", "Ad Soyad", "Sınıf", "Telefon", "Veli", "Veli telefonu"]}
          rows={missing.map((s) => [s.studentNo, `${s.firstName} ${s.lastName}`, s.classroom?.name ?? "", s.phone, s.parentName, s.parentPhone])}
        />
      </div>
      <p className="mb-3 text-sm text-lead">
        {scope ? <>Dersin sınıfı <b>{scope}</b> öğrencilerinden sonucu olmayanlar</> : "Sınava girdiği sınıflardaki öğrencilerden sonucu olmayanlar"}: <b>{missing.length}</b> / {expected} öğrenci.
      </p>
      {missing.length === 0 ? (
        <Empty>Tüm öğrenciler sınava girmiş. </Empty>
      ) : (
        <div className="card overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-paper">
              <tr>
                <th className={th}>No</th>
                <th className={th}>Ad Soyad</th>
                <th className={th}>Sınıf</th>
                <th className={th}>Veli</th>
                <th className={th}>Veli telefonu</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-rule/70">
              {missing.map((s) => (
                <tr key={s.id}>
                  <td className={`${td} num`}>{s.studentNo}</td>
                  <td className={td}>
                    <Link href={`/kurum/ogrenciler/${s.id}`} className="font-medium hover:text-brand-600">{s.firstName} {s.lastName}</Link>
                  </td>
                  <td className={td}>{s.classroom?.name}</td>
                  <td className={td}>{s.parentName || "—"}</td>
                  <td className={td}>{s.parentPhone ? <a className="num underline decoration-rule underline-offset-4 hover:decoration-graphite" href={`tel:${s.parentPhone.replace(/\s/g, "")}`}>{s.parentPhone}</a> : "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}
