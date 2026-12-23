"use client";
import { Fragment, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { STATUS_ORDER, statusesFor } from "@/modules/homework";
import { send as request } from "@/shared/ui/request";
import HomeworkItems, { type Item } from "./HomeworkItems";

type Row = { studentId: string; studentNo: string; name: string; status: string; note: string; /** Bitirdiği maddeler */ done: string[] };
type Patch = { status?: string; note?: string };
type SaveState = "idle" | "saving" | "saved" | "error" | "checkError";

/**
 * Öğrenci durumları: her değişiklik anında kaydedilir; satır yanında kayıt durumu görünür. `items`: yapılacaklar listesi, her
 * öğrencinin altında işaretlenir (verilmezse ödev liste taşımaz: ezber).
 */
export default function StatusEditor({ homeworkId, rows: initial, kind, items: initialItems }: { homeworkId: string; rows: Row[]; kind?: string; items?: Item[] }) {
  const STATUS = statusesFor(kind);
  const router = useRouter();
  const [rows, setRows] = useState(initial);
  const [items, setItems] = useState(initialItems ?? []);
  const [state, setState] = useState<Record<string, SaveState>>({});
  const [bulk, setBulk] = useState<SaveState>("idle");

  const [pendingOnly, setPendingOnly] = useState(false);
  const [selected, setSelected] = useState<string[]>([]);
  const [failed, setFailed] = useState<Record<string, Patch>>({});
  const saving = useRef(new Set<string>());
  const bulkSaving = useRef(false);
  const visible = pendingOnly ? rows.filter((row) => row.status === "PENDING") : rows;
  const selectedRows = visible.filter((row) => selected.includes(row.studentId));
  /** Tek öğrencili ödevde sayaç, süzgeç ve toplu işlem gereksizdir */
  const single = rows.length === 1;
  const locked = bulk === "saving" || Object.values(state).includes("saving");

  const counts = useMemo(() => {
    const c: Record<string, number> = { DONE: 0, PARTIAL: 0, NOT_DONE: 0, PENDING: 0 };
    for (const r of rows) c[r.status] = (c[r.status] ?? 0) + 1;
    return c;
  }, [rows]);

  async function send(updates: { studentId: string; status?: string; note?: string }[]) {
    const r = await request(`/api/org/homework/${homeworkId}/statuses`, "PATCH", { updates });
    return r.ok;
  }

  async function update(studentId: string, patch: Patch) {
    if (bulkSaving.current || saving.current.has(studentId)) return;
    saving.current.add(studentId);
    setState((s) => ({ ...s, [studentId]: "saving" }));
    const ok = await send([{ studentId, ...patch }]);
    setState((s) => ({ ...s, [studentId]: ok ? "saved" : "error" }));
    saving.current.delete(studentId);
    if (ok) {
      setRows((rs) => rs.map((r) => r.studentId === studentId ? { ...r, ...patch } : r));
      router.refresh();
    } else {
      setFailed((current) => ({ ...current, [studentId]: patch }));
    }
  }

  async function check(studentId: string, itemId: string, done: boolean) {
    if (bulkSaving.current || saving.current.has(studentId)) return;
    saving.current.add(studentId);
    setState((s) => ({ ...s, [studentId]: "saving" }));
    const r = await request(`/api/org/homework/${homeworkId}/checks`, "PATCH", { itemId, studentId, done });
    saving.current.delete(studentId);
    setState((s) => ({ ...s, [studentId]: r.ok ? "saved" : "checkError" }));
    if (!r.ok) return;
    setRows((rs) => rs.map((row) => row.studentId === studentId ? { ...row, done: done ? [...row.done, itemId] : row.done.filter((id) => id !== itemId) } : row));
    router.refresh();
  }

  async function markAll(status: string, targets = rows) {
    if (bulkSaving.current || saving.current.size || !targets.length) return;
    bulkSaving.current = true;
    const ids = new Set(targets.map((row) => row.studentId));
    setBulk("saving");
    const ok = await send(targets.map((r) => ({ studentId: r.studentId, status })));
    bulkSaving.current = false;
    setBulk(ok ? "saved" : "error");
    if (ok) {
      setRows((current) => current.map((row) => ids.has(row.studentId) ? { ...row, status } : row));
      setState((current) => Object.fromEntries(Object.entries(current).filter(([id]) => !ids.has(id))));
      setSelected((current) => current.filter((id) => !ids.has(id)));
      router.refresh();
    }
  }

  return (
    <div className="card overflow-hidden">
      {!single && <div className="flex flex-wrap items-center gap-2 border-b border-rule p-4">
        {STATUS_ORDER.map((s) => (
          <span key={s} className={`badge px-3 py-1 text-sm ${STATUS[s].cls}`}>
            {STATUS[s].label}: <b className="ml-1">{counts[s]}</b>
          </span>
        ))}
        <div className="ml-auto flex items-center gap-2">
          <span className="text-xs text-lead">
            {bulk === "saving" ? "Kaydediliyor…" : bulk === "saved" ? "Toplu işlem kaydedildi ✓" : bulk === "error" ? "Toplu işlem kaydedilemedi" : "Değişiklikler anında kaydedilir"}
          </span>
          <button className="btn-secondary py-1.5" onClick={() => markAll("DONE")} disabled={locked}>
            ✓ Tümünü “{STATUS.DONE.label}” işaretle
          </button>
          <button className="btn-secondary py-1.5" onClick={() => markAll("PENDING")} disabled={locked}>
            Sıfırla
          </button>
        </div>
      </div>}
      {!single && <div className="flex flex-wrap items-center gap-2 border-b border-rule px-4 py-2 text-sm">
        <label className="flex items-center gap-2">
          <input type="checkbox" checked={pendingOnly} onChange={(event) => {
            setPendingOnly(event.target.checked);
            setSelected([]);
          }} />
          Yalnızca kontrol bekleyenler
        </label>
        {selectedRows.length > 0 && <button className="btn-secondary" disabled={locked}
          onClick={() => markAll("DONE", selectedRows)}>Seçili {selectedRows.length} öğrenciyi “{STATUS.DONE.label}” işaretle</button>}
      </div>}
      {initialItems && <HomeworkItems homeworkId={homeworkId} items={items} onChange={(next) => {
        setItems(next);
        setRows((rs) => rs.map((r) => ({ ...r, done: r.done.filter((id) => next.some((i) => i.id === id)) })));
        router.refresh();
      }} />}
      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="bg-paper">
            <tr>
              <th className="px-3 py-2 text-left text-xs font-semibold text-lead">No</th>
              <th className="px-3 py-2 text-left text-xs font-semibold text-lead">Öğrenci</th>
              <th className="px-3 py-2 text-left text-xs font-semibold text-lead">Durum</th>
              <th className="px-3 py-2 text-left text-xs font-semibold text-lead">Not</th>
              <th className="w-20" />
            </tr>
          </thead>
          <tbody className="divide-y divide-rule/70">
            {visible.map((r) => (
              <Fragment key={r.studentId}>
              <tr className={items.length ? "border-b-0" : ""}>
                <td className="px-3 py-2 num text-xs text-lead">
                  {!single && <input type="checkbox" className="mr-2" aria-label={`${r.name} seç`}
                    checked={selected.includes(r.studentId)} onChange={(event) => {
                      const checked = event.target.checked;
                      setSelected((current) => checked ? [...current, r.studentId] : current.filter((id) => id !== r.studentId));
                    }} />}
                  {r.studentNo}
                </td>
                <td className="px-3 py-2 font-medium">{r.name}</td>
                <td className="px-3 py-2">
                  <div className="flex flex-wrap gap-1">
                    {STATUS_ORDER.map((s) => (
                      <button
                        key={s}
                        disabled={bulk === "saving" || state[r.studentId] === "saving"}
                        onClick={() => r.status !== s && update(r.studentId, { status: s })}
                        className={`rounded-md px-2.5 py-1 text-xs font-semibold ring-1 ${r.status === s ? STATUS[s].on : "text-lead ring-rule hover:bg-paper"}`}
                      >
                        {STATUS[s].label}
                      </button>
                    ))}
                  </div>
                </td>
                <td className="px-3 py-2">
                  <NoteInput key={r.note} value={r.note} disabled={bulk === "saving" || state[r.studentId] === "saving"} onSave={(note) => update(r.studentId, { note })} />
                </td>
                <td className="px-3 py-2 text-xs">
                  {state[r.studentId] === "saving" && <span className="text-lead">Kaydediliyor…</span>}
                  {state[r.studentId] === "saved" && <span className="text-emerald-700">Kaydedildi ✓</span>}
                  {state[r.studentId] === "error" && <div className="text-red-700" role="status">
                    Kaydedilemedi
                    <button className="ml-2 underline" disabled={locked} onClick={() => update(r.studentId, failed[r.studentId])}>Tekrar dene</button>
                  </div>}
                  {state[r.studentId] === "checkError" && <span className="text-red-700" role="status">Madde kaydedilemedi, yeniden işaretleyin</span>}
                </td>
              </tr>
              {items.length > 0 && (
                <tr className="!border-t-0">
                  <td colSpan={5} className="px-3 pb-3">
                    <div className="max-sm:sticky max-sm:left-3 max-sm:w-[calc(100vw-4rem)]">
                      <ul className="grid gap-x-4 sm:grid-cols-2 lg:grid-cols-3">
                        {items.map((i) => {
                          const done = r.done.includes(i.id);
                          return (
                            <li key={i.id}>
                              <label className="flex cursor-pointer items-start gap-2 py-1">
                                <input type="checkbox" className="mt-0.5" checked={done} disabled={bulk === "saving" || state[r.studentId] === "saving"}
                                  onChange={(e) => check(r.studentId, i.id, e.target.checked)} />
                                <span className={`min-w-0 break-words ${done ? "text-lead line-through" : ""}`}>{i.text}</span>
                              </label>
                            </li>
                          );
                        })}
                      </ul>
                      <p className="mt-0.5 text-xs text-lead">
                        {r.done.length}/{items.length} madde bitti
                        {r.done.length === items.length && r.status !== "DONE" && ` · Hepsi bitti, “${STATUS.DONE.label}” işaretleyebilirsiniz.`}
                      </p>
                    </div>
                  </td>
                </tr>
              )}
              </Fragment>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function NoteInput({ value, disabled, onSave }: { value: string; disabled: boolean; onSave: (v: string) => void }) {
  const [v, setV] = useState(value);
  return (
    <input
      className="input min-w-36 py-1 text-xs"
      placeholder="Not ekle…"
      disabled={disabled}
      value={v}
      onChange={(e) => setV(e.target.value)}
      onBlur={() => v !== value && onSave(v)}
      onKeyDown={(e) => e.key === "Enter" && (e.target as HTMLInputElement).blur()}
    />
  );
}
