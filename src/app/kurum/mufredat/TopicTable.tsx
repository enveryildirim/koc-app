import type { CurriculumRow } from "@/modules/curriculum";
import { td, th } from "@/shared/ui/kurum";

type Topic = Pick<CurriculumRow, "unit" | "topic" | "code" | "outcome" | "weeks">;
export type TopicColumn<Row> = { label: string; headingClass?: string; cellClass?: string; render: (row: Row) => React.ReactNode };

export default function TopicTable<Row extends Topic>({ rows, columns = [] }: {
  rows: readonly Row[];
  columns?: readonly TopicColumn<Row>[];
}) {
  const units: { unit: string; rows: Row[] }[] = [];
  for (const row of rows) {
    const last = units.at(-1);
    if (last?.unit === row.unit) last.rows.push(row);
    else units.push({ unit: row.unit, rows: [row] });
  }

  return (
    <div className="card overflow-x-auto">
      <table className={`w-full text-sm ${columns.length ? "min-w-[32rem]" : "table-fixed"}`}>
        <thead className="border-b border-rule">
          <tr>
            <th scope="col" className={th}>Konu ve kazanım</th>
            <th scope="col" className={`${th} w-20 text-right whitespace-nowrap`}>Süre (hf)</th>
            {columns.map(({ label, headingClass = "" }) => <th key={label} scope="col" className={`${th} ${headingClass}`}>{label}</th>)}
          </tr>
        </thead>
        {units.map(({ unit, rows: unitRows }, index) => (
          <tbody key={index} className="divide-y divide-rule/70 border-b border-rule last:border-b-0">
            {unit && (
              <tr>
                <th scope="rowgroup" colSpan={columns.length + 2} className="bg-paper px-3 py-1 text-left text-[12.5px] font-semibold text-lead">{unit}</th>
              </tr>
            )}
            {unitRows.map((row, rowIndex) => (
              <tr key={rowIndex} className="align-top">
                <td className={`${td} wrap-anywhere`}>
                  <div className="font-medium">{row.topic}</div>
                  {row.code && <div className="font-mono text-xs text-lead"><span className="sr-only">Kazanım kodu </span>{row.code}</div>}
                  {row.outcome && <div className="max-w-[60ch] whitespace-pre-line text-xs text-lead">{row.outcome}</div>}
                </td>
                <td className={`${td} num text-right`}>{row.weeks}</td>
                {columns.map(({ label, cellClass = "", render }) => <td key={label} className={`${td} ${cellClass}`}>{render(row)}</td>)}
              </tr>
            ))}
          </tbody>
        ))}
      </table>
    </div>
  );
}
