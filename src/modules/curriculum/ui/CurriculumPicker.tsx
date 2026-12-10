"use client";

import { useId, useRef, useState } from "react";
import Link from "next/link";
import { ChevronDown } from "lucide-react";
import { foldName } from "@/modules/catalog";
import { LinkPending } from "@/shared/ui/LinkPending";
import { gradeLabel } from "../index";

type Option = { subject: string; grade: string; topics: number; href: string };

export default function CurriculumPicker({ sets, selected }: {
  sets: Option[];
  selected?: Pick<Option, "subject" | "grade">;
}) {
  const [search, setSearch] = useState("");
  const [level, setLevel] = useState("");
  const [mobileOpen, setMobileOpen] = useState(false);
  const trigger = useRef<HTMLButtonElement>(null);
  const id = useId();
  const byGrade = new Map<string, Option[]>();
  for (const set of sets) {
    const group = byGrade.get(set.grade);
    if (group) group.push(set);
    else byGrade.set(set.grade, [set]);
  }
  const query = foldName(search);
  const terms = query ? query.split(" ") : [];
  const filter = byGrade.has(level) ? level : "";
  const activeGrade = selected?.grade ?? sets[0]?.grade;
  const results = [...byGrade].flatMap(([grade, options]) => {
    if (filter && filter !== grade) return [];
    const matches = options.filter(({ subject }) => {
      const text = foldName(`${subject} ${gradeLabel(grade)}`);
      const compact = text.replaceAll(" ", "");
      return terms.every((term) => compact.includes(term));
    });
    return matches.length ? [{ grade, matches }] : [];
  });

  function closeOnMobile() {
    if (!mobileOpen) return;
    setMobileOpen(false);
    trigger.current?.focus({ preventScroll: true });
  }

  return (
    <aside className="no-print min-w-0 lg:sticky lg:top-4 lg:self-start lg:border-r lg:border-rule lg:pr-3">
      <button
        ref={trigger}
        type="button"
        className="btn-secondary min-h-11 w-full justify-between lg:hidden"
        aria-expanded={mobileOpen}
        aria-controls={id}
        onClick={() => setMobileOpen((open) => !open)}
      >
        Müfredat seç
        <ChevronDown aria-hidden="true" size={16} className={mobileOpen ? "rotate-180" : ""} />
      </button>
      <nav id={id} aria-label="Müfredat seçimi" className={`${mobileOpen ? "mt-2" : "hidden"} lg:mt-0 lg:block`}>
        <div className="grid gap-2">
          <label>
            <span className="label text-xs">Ders veya seviye ara</span>
            <input type="search" className="input min-h-11 lg:min-h-9" placeholder="Örn. İlmihal" value={search} onChange={(e) => setSearch(e.target.value)} />
          </label>
          {byGrade.size > 1 && (
            <label>
              <span className="label text-xs">Seviye</span>
              <select className="input min-h-11 lg:min-h-9" value={filter} onChange={(e) => setLevel(e.target.value)}>
                <option value="">Tüm seviyeler</option>
                {[...byGrade.keys()].map((grade) => <option key={grade} value={grade}>{gradeLabel(grade)}</option>)}
              </select>
            </label>
          )}
        </div>
        <div className="mt-2 max-h-[min(50dvh,32rem)] space-y-1 overflow-y-auto p-1">
          {results.map(({ grade, matches }) => (
            <details
              key={JSON.stringify([grade, activeGrade, query, filter])}
              open={grade === activeGrade || Boolean(query || filter)}
              className="group"
            >
              <summary className="flex min-h-11 cursor-pointer list-none items-center gap-1.5 rounded-md px-2 text-sm font-semibold text-lead hover:bg-paper lg:min-h-8 [&::-webkit-details-marker]:hidden">
                <ChevronDown aria-hidden="true" size={14} className="shrink-0 -rotate-90 group-open:rotate-0" />
                <span className="wrap-anywhere">{gradeLabel(grade)}</span>
              </summary>
              <ul className="space-y-0.5">
                {matches.map((set) => {
                  const active = selected?.subject === set.subject && selected.grade === set.grade;
                  return (
                    <li key={set.href}>
                      <Link
                        href={set.href}
                        prefetch={false}
                        onNavigate={closeOnMobile}
                        aria-current={active ? "page" : undefined}
                        className={`flex min-h-11 items-center justify-between gap-2 rounded-md px-2 py-1.5 text-sm lg:min-h-8 ${active ? "bg-surface font-semibold ring-1 ring-rule" : "text-graphite/85 hover:bg-paper"}`}
                      >
                        <span className="wrap-anywhere">{set.subject}</span>
                        <span className="num shrink-0 text-xs font-normal text-lead">{set.topics} konu</span>
                        <LinkPending />
                      </Link>
                    </li>
                  );
                })}
              </ul>
            </details>
          ))}
          <p role="status" className={results.length ? "sr-only" : "px-2 py-1 text-sm text-lead"}>
            {!results.length && "Eşleşen müfredat bulunamadı."}
          </p>
        </div>
      </nav>
    </aside>
  );
}
