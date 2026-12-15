"use client";
import { ymd } from "@/shared/date";
import { useRouter } from "next/navigation";
import { send } from "@/shared/ui/request";
import { useState } from "react";
import { EXAM_TYPES } from "../domain";

type Opt = { id: string; label: string };

/**
 * Yeni deneme. `courses`: hocanın sınavı için ders; `formats`: okuyucu (FMT) biçimi kayıtlı sınavlar (kopyalamak için);
 * `types`: sunulan sınav şablonları (birimin türünden; verilmezse hepsi).
 */
export default function NewExam({ courses = [], formats = [], types }: { courses?: Opt[]; formats?: { id: string; name: string }[]; types?: string[] }) {
  const router = useRouter();
  const offered = Object.entries(EXAM_TYPES).filter(([k]) => !types?.length || types.includes(k));
  const [name, setName] = useState("");
  const [type, setType] = useState(() => offered[0]?.[0] ?? "SERBEST");
  const [date, setDate] = useState(() => ymd());
  const [booklets, setBooklets] = useState(2);
  const [courseId, setCourseId] = useState("");
  const [readerFrom, setReaderFrom] = useState("");
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    const r = await send<{ id: string }>("/api/org/exams", "POST", { name, type, date, booklets, courseId: courseId || null, readerFrom: readerFrom || null });
    setBusy(false);
    if (!r.ok) return setErr(r.error);
    router.push(`/kurum/denemeler/${r.data.id}?tab=key`);
  }

  const t = EXAM_TYPES[type];
  return (
    <form onSubmit={submit} className="card space-y-3 p-5">
      <div>
        <label htmlFor="sinav-adi" className="label">Sınav adı</label>
        <input id="sinav-adi" className="input" placeholder="ör. LGS Deneme 4" value={name} onChange={(e) => setName(e.target.value)} required />
      </div>
      <div className="grid grid-cols-2 gap-3">
        <div>
          <label htmlFor="sinav-turu" className="label">Tür</label>
          <select id="sinav-turu" className="input" value={type} onChange={(e) => setType(e.target.value)}>
            {offered.map(([k, v]) => (
              <option key={k} value={k}>{v.label}</option>
            ))}
          </select>
        </div>
        <div>
          <label htmlFor="sinav-tarihi" className="label">Tarih</label>
          <input id="sinav-tarihi" type="date" className="input" value={date} onChange={(e) => setDate(e.target.value)} />
        </div>
      </div>
      <p className="text-xs text-lead">
        {t.sections.map((s) => `${s.name} (${s.count})`).join(" · ")} — {t.choices} şık
        {t.wrongPer ? `, ${t.wrongPer} yanlış 1 doğruyu götürür` : ""}. Bölümleri sonraki adımda değiştirebilirsiniz.
      </p>
      <label className="flex items-center gap-2 text-sm">
        <span className="font-semibold">Kitapçık</span>
        <select className="input w-auto" value={booklets} onChange={(e) => setBooklets(Number(e.target.value))}>
            <option value={1}>Tek kitapçık</option>
            <option value={2}>A, B</option>
            <option value={3}>A, B, C</option>
            <option value={4}>A, B, C, D</option>
          </select>
      </label>
      {courses.length > 0 && (
        <div>
          <label htmlFor="sinav-dersi" className="label">Ders <span className="font-normal text-lead">(hocanın kendi sınavıysa)</span></label>
          <select id="sinav-dersi" className="input" value={courseId} onChange={(e) => setCourseId(e.target.value)}>
            <option value="">— Kurum denemesi —</option>
            {courses.map((c) => (
              <option key={c.id} value={c.id}>{c.label}</option>
            ))}
          </select>
        </div>
      )}
      {formats.length > 0 && (
        <div>
          <label htmlFor="okuyucu-bicimi" className="label">Okuyucu (FMT) biçimi</label>
          <select id="okuyucu-bicimi" className="input" value={readerFrom} onChange={(e) => setReaderFrom(e.target.value)}>
            <option value="">Varsayılan (sonra tanımlanır)</option>
            {formats.map((f) => (
              <option key={f.id} value={f.id}>“{f.name}” ile aynı</option>
            ))}
          </select>
        </div>
      )}
      {err && <p role="alert" className="text-sm text-red-700">{err}</p>}
      <button className="btn-primary w-full" disabled={busy}>Oluştur ve cevap anahtarını gir</button>
    </form>
  );
}
