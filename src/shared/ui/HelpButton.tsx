"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { helpFor, matchScore, videosOf, type HelpTopic, type HelpVideo as Video } from "@/shared/help";
import Drawer from "./Drawer";
import HelpVideo from "./HelpVideo";

/**
 * "?" yardım düğmesi ve paneli. Açık sayfanın yardımını gösterir; sayfanın yardımı yoksa düğme görünmez.
 * variant: "sidebar" kurum kenar çubuğu (daralınca yalnız simge), "icon" telefon üst çubuğu ve öğretmen başlığı.
 * shortcut: "?" tuşu paneli açar. Aynı sayfada birden çok düğme varsa yalnızca biri dinlemeli (masaüstündeki).
 * searchHint: panelin altında "Ara…" ipucu (arama kutusu olmayan öğretmen ekranında kapalı).
 * notes: birimin türüne özgü paragraflar (kurum paneli, `app/kurum/_turler`); adresi konuya uyan, amacın altında gösterilir.
 */
export default function HelpButton({ variant, shortcut = false, searchHint = true, notes = [] }: {
  variant: "sidebar" | "icon";
  shortcut?: boolean;
  searchHint?: boolean;
  notes?: HelpNote[];
}) {
  const path = usePathname();
  const topic = helpFor(path);
  const note = topic ? notes.find((n) => topic.paths.includes(n.path) && matchScore(n.path, path) >= 0) : undefined;
  const [open, setOpen] = useState(false);

  useEffect(() => setOpen(false), [path]);
  useEffect(() => {
    if (!shortcut || !topic) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "?" || e.metaKey || e.ctrlKey || e.altKey) return;
      const t = e.target as HTMLElement | null;
      if (t && (t.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(t.tagName))) return;
      // Başka bir pencere (kayıt paneli, arama) açıkken üstüne açılmasın; yardım açıksa ? kapatır
      if (!open && document.querySelector('[aria-modal="true"]')) return;
      e.preventDefault();
      setOpen((o) => !o);
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [shortcut, topic, open]);

  if (!topic) return null;
  const label = `Sayfa yardımı: ${topic.title}`;
  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-haspopup="dialog"
        aria-label={label}
        title={shortcut ? `${label} (?)` : label}
        className={
          variant === "icon"
            ? "inline-flex size-10 shrink-0 items-center justify-center rounded-md text-graphite hover:bg-surface"
            : "group flex h-[30px] w-full items-center gap-2.5 rounded-md px-2 text-left text-[14px] text-graphite/85 hover:bg-surface/60 hover:text-graphite [&>svg]:text-lead [&:hover>svg]:text-graphite group-data-[collapsed=true]/sidebar:size-9 group-data-[collapsed=true]/sidebar:justify-center group-data-[collapsed=true]/sidebar:p-0"
        }
      >
        <HelpIcon />
        {variant === "sidebar" && (
          <>
            <span className="flex-1 truncate group-data-[collapsed=true]/sidebar:hidden">Sayfa yardımı</span>
          </>
        )}
      </button>
      {/* Panel body'ye taşınır: düğme yapışkan (sticky) kenar çubuğunda; orada açılan panel ve video, sayfadaki
          konumlu öğelerin (soru kartları, başlık düğmeleri) altında kalıyordu. */}
      {open &&
        createPortal(
          <Drawer open title={topic.title} onClose={() => setOpen(false)} initialFocus="close" placement="sheet">
            <HelpContent topic={topic} note={note} searchHint={searchHint} onNavigate={() => setOpen(false)} />
          </Drawer>,
          document.body,
        )}
    </>
  );
}

function HelpIcon() {
  return (
    <svg width="17" height="17" viewBox="0 0 20 20" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round">
      <circle cx="10" cy="10" r="7.5" />
      <path d="M7.9 7.6a2.2 2.2 0 0 1 4.25.8c0 1.5-2.15 1.9-2.15 3.1" />
      <circle cx="10" cy="14.4" r="0.4" fill="currentColor" />
    </svg>
  );
}

/** Türe özgü yardım paragrafı; varsa o türdeki işin videosu da gösterilir. */
export type HelpNote = { path: string; text: string; video?: Video };

/** Panelin içi: amaç, varsa türe özgü not, videolar, "Nasıl yapılır" adımları, sık sorulanlar, ilgili sayfalar. */
export function HelpContent({ topic, note, searchHint = true, onNavigate }: { topic: HelpTopic; note?: HelpNote; searchHint?: boolean; onNavigate?: () => void }) {
  const videos = [...videosOf(topic), ...(note?.video ? [note.video] : [])];
  return (
    <div className="space-y-5 text-[14.5px] leading-relaxed">
      <p className="text-graphite">{topic.purpose}</p>
      {note && <p className="rounded-md border-l-2 border-graphite/40 bg-paper px-3 py-2 text-graphite">{note.text}</p>}

      {videos.map((v) => <HelpVideo key={v.id} video={v} />)}

      {topic.tasks && topic.tasks.length > 0 && (
        <section className="space-y-3">
          <h3 className="text-xs font-semibold text-lead">Nasıl yapılır</h3>
          {topic.tasks.map((task) => (
            <div key={task.title}>
              <h4 className="font-semibold">{task.title}</h4>
              <ol className="mt-1 list-decimal space-y-1 pl-5 marker:text-lead">
                {task.steps.map((s) => <li key={s}>{s}</li>)}
              </ol>
            </div>
          ))}
        </section>
      )}

      {topic.faq && topic.faq.length > 0 && (
        <section className="space-y-1">
          <h3 className="text-xs font-semibold text-lead">Sık sorulanlar</h3>
          <div className="divide-y divide-rule border-y border-rule">
            {topic.faq.map((f) => (
              <details key={f.q} className="group py-2">
                <summary className="flex cursor-pointer list-none items-start justify-between gap-3 font-medium">
                  {f.q}
                  <span aria-hidden="true" className="mt-0.5 text-lead transition-transform group-open:rotate-45">+</span>
                </summary>
                <p className="mt-1 text-lead">{f.a}</p>
              </details>
            ))}
          </div>
        </section>
      )}

      {topic.related && topic.related.length > 0 && (
        <section className="space-y-1">
          <h3 className="text-xs font-semibold text-lead">İlgili sayfalar</h3>
          <ul className="flex flex-wrap gap-2">
            {topic.related.map((r) => (
              <li key={r.href}>
                <Link href={r.href} onClick={onNavigate} className="btn-secondary px-2.5 py-1 text-[13px]">{r.label}</Link>
              </li>
            ))}
          </ul>
        </section>
      )}

      {searchHint && (
        <p className="border-t border-rule pt-3 text-[13px] text-lead">
          Aradığınız kayda ya da sayfaya hızlıca gitmek için “Ara…” kutusunu kullanın (⌘K / Ctrl+K).
        </p>
      )}
    </div>
  );
}
