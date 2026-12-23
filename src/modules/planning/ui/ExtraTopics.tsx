"use client";
import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { fmtDay } from "@/shared/date";
import { send } from "@/shared/ui/request";

type Extra = { id: string; topic: string; date: string; sessionId: string | null };

/** Konu takibi sayfasında: derste işlenen, planda olmayan konular. İlerlemeye ve gecikmeye girmez. */
export default function ExtraTopics({ items }: { items: Extra[] }) {
  const router = useRouter();
  const [pending, setPending] = useState<string | null>(null);
  if (!items.length) return null;

  async function remove(x: Extra) {
    if (!confirm(`“${x.topic}” silinsin mi?`)) return;
    setPending(x.id);
    const r = await send(`/api/org/plans/extra-topics/${x.id}`, "DELETE");
    setPending(null);
    if (!r.ok) return alert(r.error);
    router.refresh();
  }

  return (
    <section className="mt-6">
      <h2 className="card-title">Plan dışı işlenenler</h2>
      <p className="mb-2 text-[13px] text-lead">Yoklama ekranında yazılan, planda olmayan konular. Plan ilerlemesine sayılmaz.</p>
      <ul className="card divide-y divide-rule/70 text-sm">
        {items.map((x) => {
          const day = fmtDay(x.date, { day: "numeric", month: "short" });
          return (
            <li key={x.id} className="flex items-center gap-3 px-3 py-1.5">
              <span className="w-16 shrink-0 text-lead">
                {x.sessionId ? <Link href={`/kurum/yoklama/al?session=${x.sessionId}`} className="underline decoration-rule underline-offset-2 hover:text-graphite" title="İşlendiği dersin yoklaması">{day}</Link> : day}
              </span>
              <span className="min-w-0 flex-1 break-words">{x.topic}</span>
              <button type="button" disabled={pending === x.id} onClick={() => remove(x)} className="shrink-0 text-xs text-lead hover:text-red-700">Sil</button>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
