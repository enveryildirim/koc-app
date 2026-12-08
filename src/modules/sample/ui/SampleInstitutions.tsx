"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { fmtDateTime } from "@/shared/date";
import { send } from "@/shared/ui/request";
import { SAMPLE_DEFAULT_NAME, type SampleInstitutionRow } from "../index";

type Created = { name: string; classes: number; students: number; teachers: number; lessons: number; homework: number };
type Refreshed = { lessons: number; homework: number; marked: number };

/**
 * Yönetim paneli → Örnek kurumlar: sahte verili kurum açma ve bugüne getirme. Oluşturma yarım dakika kadar sürer;
 * yönetici isterse kuruma "kurum yöneticisi" olarak eklenir ve kurum değiştiriciden geçer.
 */
export default function SampleInstitutions({ samples }: { samples: SampleInstitutionRow[] }) {
  const router = useRouter();
  const [name, setName] = useState("");
  const [addMe, setAddMe] = useState(true);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  async function create(e: React.FormEvent) {
    e.preventDefault();
    setBusy("new");
    setError("");
    setMessage("");
    const r = await send<Created>("/api/admin/sample-institutions", "POST", { name: name.trim(), addMe });
    setBusy(null);
    if (!r.ok) {
      router.refresh();
      return setError(r.error);
    }
    const d = r.data;
    setName("");
    setMessage(`${d.name} açıldı: ${d.classes} sınıf, ${d.students} öğrenci, ${d.teachers} öğretmen, ${d.lessons} dersin yoklaması, ${d.homework} ödev.${addMe ? " Kurum değiştiriciden geçebilirsiniz." : ""}`);
    router.refresh();
  }

  async function refresh(s: SampleInstitutionRow) {
    setBusy(s.id);
    setError("");
    setMessage("");
    const r = await send<Refreshed>(`/api/admin/sample-institutions/${s.id}/refresh`, "POST");
    setBusy(null);
    if (!r.ok) return setError(r.error);
    const d = r.data;
    setMessage(d.lessons || d.homework || d.marked
      ? `${s.name} bugüne getirildi: ${d.lessons} dersin yoklaması, ${d.homework} yeni ödev, ${d.marked} ödev işaretlendi.`
      : `${s.name} zaten güncel.`);
    router.refresh();
  }

  return (
    <section className="card mt-6 p-4 sm:p-6" aria-labelledby="ornek-kurumlar">
      <h2 id="ornek-kurumlar" className="card-title">Örnek kurumlar</h2>
      <p className="mt-1 max-w-[70ch] text-sm text-lead">
        Demo, tanıtım videosu ve deneme için sahte verili kurum: 4 sınıf, 64 öğrenci, 9 öğretmen ve etüt mesulü, ders programı, tatiller, müfredat,
        yıllık planlar, son dört haftanın yoklaması ve ödevleri, 3 TYT denemesi, sözlü / yazılı notları. Tarihler bugüne göre üretilir;
        &quot;Bugüne getir&quot; aradan geçen günlerin yoklama ve ödevlerini ekler. Adlar uydurmadır, telefon numarası yoktur.
      </p>

      <form onSubmit={create} className="mt-4 flex flex-wrap items-end gap-3">
        <div className="min-w-56 flex-1 sm:max-w-xs">
          <label className="label" htmlFor="sample-name">Kurum adı</label>
          <input id="sample-name" className="input" maxLength={120} placeholder={SAMPLE_DEFAULT_NAME} value={name} onChange={(e) => setName(e.target.value)} disabled={busy !== null} />
        </div>
        <label className="flex items-center gap-2 pb-2 text-sm">
          <input type="checkbox" checked={addMe} onChange={(e) => setAddMe(e.target.checked)} disabled={busy !== null} />
          Beni kurum yöneticisi olarak ekle
        </label>
        <button className="btn-primary" disabled={busy !== null}>{busy === "new" ? "Oluşturuluyor… (yarım dakika kadar)" : "Örnek kurum oluştur"}</button>
      </form>

      {error && <p role="alert" className="mt-3 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>}
      {message && <p role="status" className="mt-3 text-sm text-emerald-700">{message}</p>}

      {samples.length > 0 && (
        <div className="mt-4 overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="border-b border-rule text-left text-xs text-lead">
              <tr>
                <th className="py-2 pr-4">Kurum</th>
                <th className="py-2 pr-4">Oluşturuldu</th>
                <th className="py-2 pr-4">Son getirme</th>
                <th />
              </tr>
            </thead>
            <tbody className="divide-y divide-rule/70">
              {samples.map((s) => (
                <tr key={s.id}>
                  <td className="py-2 pr-4 font-medium">{s.name}</td>
                  <td className="num py-2 pr-4 whitespace-nowrap text-lead">{fmtDateTime(s.createdAt, { dateStyle: "medium", timeStyle: "short" })}</td>
                  <td className="num py-2 pr-4 whitespace-nowrap text-lead">{fmtDateTime(s.refreshedAt, { dateStyle: "medium", timeStyle: "short" })}</td>
                  <td className="py-2 text-right">
                    <button className="btn-secondary py-1 text-[13px]" disabled={busy !== null} onClick={() => refresh(s)}>
                      {busy === s.id ? "Getiriliyor…" : "Bugüne getir"}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
