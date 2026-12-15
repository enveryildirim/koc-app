import { EXAM_TYPES } from "../domain";
import type { BankExamBuilderState } from "./useBankExamBuilder";

/** Deneme bilgileri: ne hazırlandığı, kimin için, ad, tür, tarih, kitapçık. */
export default function BankExamMeta({ b }: { b: BankExamBuilderState }) {
  const { meta, setMeta, worksheet, courses, suggestedName, changeType, changeCourse, studentSetup, examTypes } = b;
  // Birimin türünde sunulmayan şablon gizlenir; düzenlenen denemenin kendi türü her zaman listede kalır
  const offered = Object.entries(EXAM_TYPES).filter(([k]) => !examTypes?.length || examTypes.includes(k) || k === meta.type);
  return (
    <div className="card mb-4 flex flex-wrap items-end gap-3 px-4 py-3">
      {!studentSetup && <div className="w-full">
        <span className="label">Ne hazırlıyorsunuz?</span>
        <div className="flex flex-wrap gap-1.5">
          {[["EXAM", "Sınav / deneme (puanlanır)"], ["WORKSHEET", "Çalışma kağıdı (puanlanmaz, yalnızca yazdırılır)"]].map(([k, l]) => (
            <button
              key={k}
              type="button"
              onClick={() => setMeta({ ...meta, purpose: k, booklets: k === "WORKSHEET" ? 1 : meta.booklets })}
              className={`rounded-md px-3 py-1.5 text-sm font-semibold ${meta.purpose === k ? "bg-graphite text-surface" : "ring-1 ring-rule"}`}
            >
              {l}
            </button>
          ))}
        </div>
      </div>}
      {!studentSetup && courses.length > 0 && (
        <label>
          <span className="label">Kimin için?</span>
          <select
            className="input"
            title="Bir sınıfın dersini seçerseniz sınav o dersin sınavı olur; sonuçlar dersin öğrencilerine bağlanır"
            value={meta.courseId}
            onChange={(e) => changeCourse(e.target.value)}
          >
            <option value="">Kurum geneli (belirli bir ders değil)</option>
            {courses.map((c) => (
              <option key={c.id} value={c.id}>{c.label}</option>
            ))}
          </select>
        </label>
      )}
      <label className="min-w-56 flex-1">
        <span className="label">{worksheet ? "Çalışma kağıdı adı" : "Deneme adı"}</span>
        <input className="input" value={meta.name} onChange={(e) => setMeta({ ...meta, name: e.target.value })} placeholder={suggestedName} title="Boş bırakılırsa gri yazan ad kullanılır" />
      </label>
      {!studentSetup && !worksheet && (
        <label>
          <span className="label">Sınav türü</span>
          <select className="input" value={meta.type} onChange={(e) => changeType(e.target.value)} title="LGS / TYT / AYT: bölümler ve soru sayıları şablondan gelir. Serbest: bölümleri siz belirlersiniz.">
            {offered.map(([k, t]) => <option key={k} value={k}>{t.label}</option>)}
          </select>
        </label>
      )}
      <label>
        <span className="label">Tarih</span>
        <input type="date" className="input" value={meta.date} onChange={(e) => setMeta({ ...meta, date: e.target.value })} />
      </label>
      {!studentSetup && !worksheet && <label>
        <span className="label">Kitapçık</span>
        <select className="input" value={meta.booklets} onChange={(e) => setMeta({ ...meta, booklets: Number(e.target.value) })} title="A dışındaki kitapçıklarda sorular bölüm içinde karıştırılır">
          <option value={1}>Tek kitapçık</option>
          <option value={2}>A, B</option>
          <option value={3}>A, B, C</option>
          <option value={4}>A, B, C, D</option>
        </select>
      </label>}
    </div>
  );
}
