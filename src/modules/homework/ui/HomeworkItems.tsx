"use client";
import { useState } from "react";
import { send } from "@/shared/ui/request";

export type Item = { id: string; text: string };

/** Ödevin yapılacaklar listesini düzenleme: madde ekle, sil. İşaretleme öğrenci satırındadır. */
export default function HomeworkItems({ homeworkId, items, onChange }: { homeworkId: string; items: Item[]; onChange: (items: Item[]) => void }) {
  const [text, setText] = useState("");
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function add(e: React.FormEvent) {
    e.preventDefault();
    if (!text.trim() || busy) return;
    setBusy(true);
    setError("");
    const r = await send<Item>(`/api/org/homework/${homeworkId}/items`, "POST", { text });
    setBusy(false);
    if (!r.ok) return setError(r.error);
    setText("");
    onChange([...items, { id: r.data.id, text: r.data.text }]);
  }

  async function remove(item: Item) {
    if (!confirm(`“${item.text}” maddesi ve öğrencilerin işaretleri silinsin mi?`)) return;
    setBusy(true);
    setError("");
    const r = await send(`/api/org/homework/${homeworkId}/items/${item.id}`, "DELETE");
    setBusy(false);
    if (!r.ok) return setError(r.error);
    onChange(items.filter((i) => i.id !== item.id));
  }

  return (
    <div className="border-b border-rule px-4 py-2 text-sm">
      <button type="button" className="font-medium text-brand-600 hover:underline" aria-expanded={open} onClick={() => setOpen(!open)}>
        {open ? "Listeyi kapat" : items.length ? `Yapılacaklar listesini düzenle (${items.length})` : "+ Yapılacaklar listesi ekle"}
      </button>
      {open && (
        <div className="mt-2 max-w-xl space-y-2">
          {items.length > 0 && (
            <ol className="divide-y divide-rule/70">
              {items.map((i) => (
                <li key={i.id} className="flex items-center gap-3 py-1.5">
                  <span className="min-w-0 flex-1 break-words">{i.text}</span>
                  <button type="button" className="link-danger shrink-0" disabled={busy} aria-label={`“${i.text}” maddesini sil`} onClick={() => remove(i)}>Sil</button>
                </li>
              ))}
            </ol>
          )}
          <form onSubmit={add} className="flex gap-2">
            <input className="input" aria-label="Yeni madde" placeholder="Ör. Taslak çizim" maxLength={200} value={text} onChange={(e) => setText(e.target.value)} />
            <button className="btn-secondary shrink-0" disabled={busy || !text.trim()}>Ekle</button>
          </form>
          {error && <p role="alert" className="text-red-700">{error}</p>}
        </div>
      )}
    </div>
  );
}
