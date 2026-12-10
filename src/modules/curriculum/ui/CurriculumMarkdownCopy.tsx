"use client";

import { useState } from "react";
import { menuItem } from "@/shared/ui/ActionMenu";

export default function CurriculumMarkdownCopy({ markdown }: { markdown: string }) {
  const [status, setStatus] = useState<"idle" | "copied" | "manual">("idle");

  async function copy() {
    try {
      await navigator.clipboard.writeText(markdown);
      setStatus("copied");
    } catch {
      setStatus("manual");
    }
  }

  return (
    <>
      <button type="button" className={menuItem} onClick={copy} data-stay>
        Müfredatı Markdown olarak kopyala
      </button>
      <p role="status" className={status === "idle" ? "sr-only" : "px-3 pb-2 text-xs text-lead"}>
        {status === "copied" && "Müfredat kopyalandı."}
        {status === "manual" && "Panoya erişilemedi. Metni elle kopyalayabilirsiniz."}
      </p>
      {status === "manual" && (
        <textarea
          className="input mb-2 w-full resize-y font-mono text-xs"
          aria-label="Markdown müfredatı"
          rows={5}
          readOnly
          value={markdown}
          onFocus={(event) => event.currentTarget.select()}
        />
      )}
    </>
  );
}
