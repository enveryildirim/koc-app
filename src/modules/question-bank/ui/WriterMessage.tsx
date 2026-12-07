"use client";

/** Kayıt iletisi. confirm varsa (havuzda aynısı var) karar düğmeleriyle uyarı olarak gösterilir. */
export type Msg = { ok: boolean; text: string; confirm?: () => void };

export default function WriterMessage({ msg, busy, onCancel }: { msg: Msg; busy: boolean; onCancel: () => void }) {
  if (!msg.confirm) return <p className={`mt-2 text-sm ${msg.ok ? "text-emerald-700" : "text-red-700"}`} role="status">{msg.text}</p>;
  return (
    <div className="mt-2 rounded-md border border-amber-300 bg-amber-50 px-3 py-2 text-sm text-amber-900" role="alert">
      <p>{msg.text}</p>
      <div className="mt-2 flex gap-2">
        <button type="button" className="btn-secondary px-3 py-1 text-xs" disabled={busy} onClick={msg.confirm}>Yine de kaydet</button>
        <button type="button" className="px-2 py-1 text-xs text-lead hover:text-graphite" disabled={busy} onClick={onCancel}>Vazgeç</button>
      </div>
    </div>
  );
}
