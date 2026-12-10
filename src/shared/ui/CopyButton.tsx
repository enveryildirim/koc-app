"use client";

import { useState } from "react";
import { Check, Copy } from "lucide-react";

export default function CopyButton({ value, label, primary = false }: { value: string; label: string; primary?: boolean }) {
  const [status, setStatus] = useState<{ value: string; ok: boolean }>();
  const current = status?.value === value ? status : undefined;
  const text = current ? (current.ok ? "Kopyalandı" : "Elle kopyalayın") : label;
  const Icon = current?.ok ? Check : Copy;

  async function copy() {
    try {
      await navigator.clipboard.writeText(value);
      setStatus({ value, ok: true });
    } catch {
      setStatus({ value, ok: false });
    }
  }

  return (
    <button type="button" onClick={copy} className={`${primary ? "btn-primary" : "btn-secondary"} shrink-0`}>
      <Icon aria-hidden="true" className="size-4" />
      <span aria-live="polite">{text}</span>
    </button>
  );
}
