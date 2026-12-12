export function attendanceLateMinutes(statuses: Record<string, string>, minutes: Record<string, string>) {
  const result: Record<string, number | null> = {};
  for (const [id, status] of Object.entries(statuses)) {
    if (status !== "LATE") continue;
    const raw = minutes[id]?.trim();
    const value = raw ? Number(raw) : null;
    if (value !== null && (!Number.isInteger(value) || value < 1 || value > 2147483647)) return null;
    result[id] = value;
  }
  return result;
}

export default function LateMinutesInput({ name, value, onChange }: { name: string; value: string; onChange: (value: string) => void }) {
  return (
    <label className="flex basis-full items-center gap-2 px-3.5 pb-2 text-xs text-lead">
      Kaç dakika geç geldi?
      <input className="input num w-20" inputMode="numeric" type="number" min={1} step={1}
        aria-label={`${name} kaç dakika geç geldi?`} value={value} onChange={(event) => onChange(event.target.value)} />
      dk
    </label>
  );
}
