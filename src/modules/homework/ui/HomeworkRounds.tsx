import Link from "next/link";
import { countStatuses, statusesFor } from "../labels";

type Round = { id: string; round: number; dueDate: Date; statuses: { studentId: string; status: string }[]; items: { checks: { studentId: string }[] }[] };

/** Haftalara yayılan işin bütün kontrolleri, eskiden yeniye; bakılan kontrol bağlantı değildir. Tek kontrol varsa görünmez. */
export default function HomeworkRounds({ rounds, currentId, kind, hrefBase }: { rounds: Round[]; currentId: string; kind: string; hrefBase: string }) {
  if (rounds.length < 2) return null;
  const STATUS = statusesFor(kind);
  // Öğrenciye özel bakışta yalnızca bu öğrencilerin geçmişi anlamlıdır; tek öğrencide durumu ve bitirdiği madde sayısı yazar
  const current = rounds.find((r) => r.id === currentId);
  const only = current?.statuses.length === 1 ? current.statuses[0].studentId : null;
  const summary = (r: Round) => {
    if (only) {
      const status = r.statuses.find((s) => s.studentId === only)?.status;
      if (!status) return "";
      const done = r.items.filter((i) => i.checks.some((c) => c.studentId === only)).length;
      return `${r.items.length ? `${done}/${r.items.length} madde · ` : ""}${STATUS[status]?.label ?? status}`;
    }
    const c = countStatuses(r.statuses);
    return [`${c.total} öğrenci`, ...(["DONE", "PARTIAL", "NOT_DONE", "PENDING"] as const).filter((s) => c[s]).map((s) => `${c[s]} ${STATUS[s].label.toLocaleLowerCase("tr-TR")}`)].join(" · ");
  };
  return (
    <section className="card mt-4 p-4" aria-labelledby="kontroller-baslik">
      <h2 id="kontroller-baslik" className="card-title">Kontroller</h2>
      <ol className="mt-2 divide-y divide-rule/70 text-sm">
        {rounds.filter((r) => !only || r.statuses.some((s) => s.studentId === only)).map((r) => {
          const label = `${r.round}. kontrol · ${r.dueDate.toLocaleDateString("tr-TR", { day: "numeric", month: "long" })}`;
          return (
            <li key={r.id} className="flex flex-wrap items-baseline justify-between gap-x-3 py-1.5">
              {r.id === currentId ? <b aria-current="page">{label}</b> : <Link href={`${hrefBase}/${r.id}`} className="font-medium text-brand-600 hover:underline">{label}</Link>}
              <span className="text-lead">{summary(r)}</span>
            </li>
          );
        })}
      </ol>
    </section>
  );
}
