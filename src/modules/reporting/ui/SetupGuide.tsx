"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { send } from "@/shared/ui/request";
import type { SetupStep } from "../internal/dashboard";

/**
 * Özet'teki kurulum kontrol listesi. Tamamlanan adım tek satır (sayısıyla), eksik adım açıklamasıyla gösterilir;
 * sıradaki adımın eylemi birincil düğmedir. Kurumun kullanmadığı adım atlanabilir, atlanan geri alınabilir.
 * Bütün adımlar tamamlanınca ya da kalanlar atlanınca liste gösterilmez.
 */
export default function SetupGuide({ steps }: { steps: SetupStep[] }) {
  const router = useRouter();
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState("");
  const settled = (s: SetupStep) => s.count > 0 || s.skipped;
  const next = steps.find((s) => !settled(s));
  if (!next) return null;
  const done = steps.filter((s) => s.count > 0).length;
  const skipped = steps.filter((s) => s.skipped).length;

  async function skip(key: string, value: boolean) {
    setBusy(key);
    setError("");
    const r = await send("/api/org/settings/setup", "PUT", { key, skipped: value });
    setBusy(null);
    if (!r.ok) return setError(r.error);
    router.refresh();
  }

  return (
    <section className="card mb-5 px-4 py-3" aria-labelledby="kurulum-baslik">
      <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
        <h2 id="kurulum-baslik" className="card-title">
          Kurumunuzu kurun{" "}
          <span className="num font-normal text-lead">· {done}/{steps.length} adım{skipped > 0 && `, ${skipped} atlandı`}</span>
        </h2>
        <span className="text-xs text-lead">Adımlar tamamlandıkça işaretlenir; hepsi bitince bu liste kaybolur.</span>
      </div>
      <div className="mt-2 h-1 overflow-hidden rounded-full bg-mist" aria-hidden="true">
        <div className="h-full rounded-full bg-emerald-600" style={{ width: `${(done / steps.length) * 100}%` }} />
      </div>
      {error && <p role="alert" className="mt-2 text-sm text-red-700">{error}</p>}
      <ol className="mt-2 divide-y divide-rule/70">
        {steps.map((s, i) => {
          const ok = s.count > 0;
          const isNext = s.key === next.key;
          return (
            <li key={s.key} aria-current={isNext ? "step" : undefined} className={`flex flex-wrap items-start gap-x-3 gap-y-1 py-2 sm:flex-nowrap ${s.skipped ? "opacity-60" : ""}`}>
              <span
                aria-hidden="true"
                className={`num mt-0.5 inline-flex size-5 shrink-0 items-center justify-center rounded-full text-[11px] font-semibold ${
                  ok ? "bg-emerald-600 text-white" : isNext ? "bg-graphite text-surface" : "text-lead ring-1 ring-rule"
                }`}
              >
                {ok ? "✓" : i + 1}
              </span>
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-baseline gap-x-2">
                  <span className={`text-[14px] ${ok || s.skipped ? "text-lead" : "font-semibold text-graphite"}`}>{s.label}</span>
                  {ok && <span className="num text-[13px] text-emerald-800">{s.summary}</span>}
                  {s.skipped && <span className="text-[13px] text-lead">Atlandı</span>}
                  <span className="sr-only">{ok ? "(tamamlandı)" : s.skipped ? "(atlandı)" : "(yapılmadı)"}</span>
                </div>
                {!ok && !s.skipped && <p className="text-[13px] leading-snug text-lead">{s.hint}</p>}
              </div>
              <div className="flex shrink-0 basis-full items-center gap-3 pl-8 text-[13px] sm:basis-auto sm:pl-0">
                {!ok && !s.skipped && s.skippable && (
                  <button type="button" disabled={busy !== null} onClick={() => skip(s.key, true)} className="text-lead hover:text-graphite disabled:opacity-50"
                    title="Kurumunuz bu adımı kullanmıyorsa listeden çıkarın">
                    Atla
                  </button>
                )}
                {s.skipped && (
                  <button type="button" disabled={busy !== null} onClick={() => skip(s.key, false)} className="text-lead hover:text-graphite disabled:opacity-50">
                    Geri al
                  </button>
                )}
                {!ok && !s.skipped && (
                  <Link href={s.href} className={isNext ? "btn-primary py-1 text-[13px]" : "font-semibold text-graphite hover:text-ink"}>{s.action}</Link>
                )}
              </div>
            </li>
          );
        })}
      </ol>
    </section>
  );
}
