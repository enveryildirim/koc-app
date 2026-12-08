"use client";

import { useTransition } from "react";
import { useRouter } from "next/navigation";

export default function BookletOption({ label, checked, href }: { label: string; checked: boolean; href: string }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();

  return (
    <label className="flex min-h-8 cursor-pointer items-center gap-2.5 text-sm text-graphite has-[:disabled]:opacity-60">
      <input
        type="checkbox"
        checked={checked}
        disabled={pending}
        className="size-4 shrink-0 accent-brand-700"
        onChange={() => startTransition(() => router.push(href, { scroll: false }))}
      />
      {label}
    </label>
  );
}
