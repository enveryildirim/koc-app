"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useId, useRef, useState, type FormEvent } from "react";
import Drawer from "@/shared/ui/Drawer";
import { startNavProgress } from "@/shared/ui/NavProgress";
import { bankHref } from "./QuestionBankTabs";
import SubjectTopicFilter from "./SubjectTopicFilter";
import { gradeLabel } from "./gridShared";

export type AdvancedBankFilter = {
  name: string;
  label: string;
  options: [value: string, label: string][];
};

type Props = {
  subjects: string[];
  topics: Record<string, string[]>;
  grades: string[];
  values: Record<string, string>;
  scope: Record<string, string>;
  advanced: AdvancedBankFilter[];
  meaningSearch?: boolean;
  shortcuts: { name: string; value: string; label: string; count: number }[];
};

function formValues(form: HTMLFormElement | null) {
  if (!form) return {};
  return Object.fromEntries(
    [...new FormData(form)].flatMap(([key, value]) => typeof value === "string" && value.trim() ? [[key, value.trim()]] : []),
  );
}

export default function BankFilters({ subjects, topics, grades, values, scope, advanced, meaningSearch, shortcuts }: Props) {
  const router = useRouter();
  const basicForm = useRef<HTMLFormElement>(null);
  const advancedForm = useRef<HTMLFormElement>(null);
  const filterFormId = useId();
  const [open, setOpen] = useState(false);
  const active = advanced.filter(({ name }) => values[name]);
  const activeValues = Object.fromEntries(active.map(({ name }) => [name, values[name]]));
  const hasFilters = Boolean(values.q || values.subject || values.topic || values.grade || active.length);
  const hrefFor = (filters: Record<string, string>) => bankHref("org", true, { ...scope, ...filters });

  function apply(filters: Record<string, string>) {
    setOpen(false);
    const href = hrefFor(filters);
    if (href !== location.pathname + location.search) {
      startNavProgress();
      router.push(href, { scroll: false });
    }
  }

  function applyAdvanced(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    apply({ ...formValues(basicForm.current), ...formValues(event.currentTarget) });
  }

  return (
    <div className="no-print mb-3 space-y-2">
      <form ref={basicForm} aria-label="Soru ara" className="flex flex-wrap items-stretch gap-2" onSubmit={(event) => {
        event.preventDefault();
        apply({ ...activeValues, ...formValues(event.currentTarget) });
      }}>
        <label className="relative min-w-0 flex-1 lg:max-w-96">
          <span className="sr-only">Sorularda ara</span>
          <svg viewBox="0 0 20 20" width="16" height="16" aria-hidden="true" className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-lead">
            <circle cx="8.5" cy="8.5" r="5.5" fill="none" stroke="currentColor" strokeWidth="1.6" />
            <path d="m13 13 4 4" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
          </svg>
          <input type="search" name="q" defaultValue={values.q ?? ""} placeholder="Örn. kesir, fiil, hücre" className="input h-full min-h-9 pl-9" />
        </label>
        <div className="order-last grid basis-full grid-cols-3 gap-2 lg:order-none lg:basis-[42%]">
          <SubjectTopicFilter subjects={subjects} topics={topics} subject={values.subject} topic={values.topic}>
            <select name="grade" defaultValue={values.grade ?? ""} className="input min-w-0" aria-label="Düzey">
              <option value="">Her düzey</option>
              {values.grade && !grades.includes(values.grade) && <option value={values.grade}>{gradeLabel(values.grade)}</option>}
              {grades.map((grade) => <option key={grade} value={grade}>{gradeLabel(grade)}</option>)}
            </select>
          </SubjectTopicFilter>
        </div>
        <button type="button" aria-haspopup="dialog" aria-expanded={open} onClick={() => setOpen(true)} className="btn-secondary">
          Filtreler{active.length > 0 && <span className="num text-ink">{active.length}</span>}
        </button>
        <button type="submit" className="btn-secondary">Ara</button>
        {meaningSearch && (
          <label className="order-last flex w-full items-center gap-2 text-[13px] text-graphite">
            <input type="checkbox" name="meaning" value="1" defaultChecked={values.meaning === "1"} />
            Anlamla da ara
          </label>
        )}
      </form>

      {hasFilters && (
        <div className="flex flex-wrap items-center gap-2 text-xs">
          {active.map(({ name, label, options }) => {
            const display = options.find(([value]) => value === values[name])?.[1] ?? values[name];
            const remaining = { ...values };
            delete remaining[name];
            return (
              <Link key={name} href={hrefFor(remaining)} scroll={false} aria-label={`${display} filtresini kaldır`} title={label}
                className="inline-flex max-w-full items-center gap-2 rounded-md bg-mist px-2.5 py-1 text-graphite hover:bg-rule">
                <span className="truncate">{display}</span><span aria-hidden="true">×</span>
              </Link>
            );
          })}
          <Link href={hrefFor({})} scroll={false} className="px-1 py-1 text-lead underline underline-offset-2 hover:text-graphite">Filtreleri temizle</Link>
        </div>
      )}

      <Drawer open={open} title="Soru filtreleri" onClose={() => setOpen(false)}
        footer={<button type="submit" form={filterFormId} className="btn-primary ml-auto">Uygula</button>}>
        {shortcuts.length > 0 && (
          <div className="mb-4 flex flex-wrap gap-2 border-b border-rule pb-4">
            {shortcuts.map(({ name, value, label, count }) => (
              <button key={name} type="button" className="btn-secondary text-[13px]" onClick={() =>
                apply({ ...formValues(basicForm.current), ...formValues(advancedForm.current), [name]: value })
              }>
                {label}
                {!hasFilters && <span className="num text-lead">{count.toLocaleString("tr-TR")}</span>}
              </button>
            ))}
          </div>
        )}
        <form id={filterFormId} ref={advancedForm} onSubmit={applyAdvanced} className="grid gap-3">
          {advanced.map(({ name, label, options }) => (
            <label key={name} className="block">
              <span className="label">{label}</span>
              <select name={name} defaultValue={values[name] ?? ""} className="input">
                <option value="">Tümü</option>
                {values[name] && !options.some(([value]) => value === values[name]) && <option value={values[name]}>{values[name]}</option>}
                {options.map(([value, text]) => <option key={value} value={value}>{text}</option>)}
              </select>
            </label>
          ))}
        </form>
      </Drawer>
    </div>
  );
}
