"use client";
import Link from "next/link";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { send } from "@/shared/ui/request";

/** Sınıfın etüt mesulünü seçme. Yalnızca etüt mesulü rolündeki öğretmenler listelenir. */
export default function ClassMentor({ classroomId, mentorId, mentors }: { classroomId: string; mentorId: string | null; mentors: { id: string; name: string }[] }) {
  const router = useRouter();
  const [value, setValue] = useState(mentorId ?? "");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function save(next: string) {
    setValue(next);
    setBusy(true);
    setError("");
    const r = await send(`/api/org/classes/${classroomId}`, "PATCH", { mentorId: next || null });
    setBusy(false);
    if (!r.ok) {
      setError(r.error);
      setValue(mentorId ?? "");
      return;
    }
    router.refresh();
  }

  return (
    <div>
      <label className="label" htmlFor="mentor">Etüt mesulü</label>
      <select id="mentor" className="input" value={value} disabled={busy} onChange={(e) => save(e.target.value)}>
        <option value="">— Atanmadı —</option>
        {mentors.map((m) => (
          <option key={m.id} value={m.id}>{m.name}</option>
        ))}
      </select>
      {!mentors.length && (
        <p className="mt-1 text-[13px] text-lead">
          Listede kimse yok. <Link href="/kurum/personel?role=mentor&new=1" className="font-medium text-brand-600 hover:underline">Etüt mesulü ekleyin</Link> ya da Personel&apos;de bir öğretmenin rolünü değiştirin.
        </p>
      )}
      {error && <p className="mt-1 text-sm text-red-700">{error}</p>}
    </div>
  );
}
