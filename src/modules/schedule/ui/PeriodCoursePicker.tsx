"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import Drawer from "@/shared/ui/Drawer";
import { send } from "@/shared/ui/request";

type Subject = { id: string; name: string; students: number; added: boolean };

/** Dersler → "AÖL derslerinden ekle": sınıftaki öğrencilerin dönem derslerinden seçilenler sınıfa eklenir. */
export default function PeriodCoursePicker({ classroom, term, subjects, open, closeHref }: {
  classroom: { id: string; name: string };
  /** Kayıt dönemi, ör. "2026–2027 1." */
  term: string;
  subjects: Subject[];
  open: boolean;
  closeHref: string;
}) {
  const router = useRouter();
  const [picked, setPicked] = useState<string[]>([]);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const close = () => {
    setPicked([]);
    setError("");
    router.replace(closeHref, { scroll: false });
  };

  async function add() {
    setBusy(true);
    setError("");
    const r = await send("/api/org/courses/from-period", "POST", { classroomId: classroom.id, subjectIds: picked });
    setBusy(false);
    if (!r.ok) return setError(r.error);
    router.refresh();
    close();
  }

  return (
    <Drawer
      open={open}
      title={`${classroom.name}: AÖL derslerinden ekle`}
      onClose={close}
      footer={
        <>
          <button className="btn-primary" disabled={busy || !picked.length} onClick={add}>{busy ? "Ekleniyor…" : picked.length ? `Ekle (${picked.length})` : "Ekle"}</button>
          <button className="btn ml-auto text-lead" onClick={close}>Vazgeç</button>
        </>
      }
    >
      <p className="text-sm text-lead">
        Sınıftaki öğrencilerin {term} dönem dersleri. İşaretledikleriniz sınıfın dersi olur; öğrencilerin dönem dersleri ve kredileri değişmez.
      </p>
      <ul className="mt-3 divide-y divide-rule/70">
        {subjects.map((s) => (
          <li key={s.id}>
            <label className={`flex items-center gap-2.5 py-2 text-sm ${s.added ? "text-lead" : "cursor-pointer"}`}>
              <input
                type="checkbox"
                checked={s.added || picked.includes(s.id)}
                disabled={s.added || busy}
                onChange={(e) => setPicked(e.target.checked ? [...picked, s.id] : picked.filter((id) => id !== s.id))}
              />
              <span className="min-w-0 flex-1">{s.name}</span>
              <span className="num shrink-0 text-[13px] text-lead">{s.added ? "ekli" : `${s.students} öğrenci`}</span>
            </label>
          </li>
        ))}
      </ul>
      {error && <p role="alert" className="mt-3 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>}
    </Drawer>
  );
}
