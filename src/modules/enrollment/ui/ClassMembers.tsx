"use client";
import { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { send as request, type Method } from "@/shared/ui/request";

type Row = { id: string; name: string; studentNo: string; homeClass: string | null };

const norm = (s: string) => s.toLocaleLowerCase("tr-TR");

/**
 * Sınıfın öğrencileri: ana sınıfı burası olanlar ve ek üyeler. Ek üyeler listeden seçilerek topluca eklenir, tek tek çıkarılır;
 * öğrencinin ana sınıfı öğrenci profilinden değiştirilir. `label`: kurum türündeki adı (Sınıf, Grup, Öğretim grubu).
 */
export default function ClassMembers({ classroomId, own, members, candidates, readOnly = false, label = "Sınıf" }: { readOnly?: boolean; classroomId: string; own: Row[]; members: Row[]; candidates: Row[]; label?: string }) {
  const router = useRouter();
  const [q, setQ] = useState("");
  const [home, setHome] = useState("");
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [open, setOpen] = useState(false);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const word = label.toLocaleLowerCase("tr-TR");
  const homes = useMemo(() => [...new Set(candidates.map((c) => c.homeClass ?? ""))].sort((a, b) => a.localeCompare(b, "tr")), [candidates]);

  const matches = useMemo(() => {
    const n = norm(q.trim());
    return candidates.filter((c) => (!home || (c.homeClass ?? "") === home) && (!n || norm(c.name).includes(n) || c.studentNo.includes(n)));
  }, [q, home, candidates]);

  async function send(url: string, method: Method, body?: unknown) {
    setBusy(true);
    setError("");
    const r = await request(url, method, body);
    setBusy(false);
    if (!r.ok) {
      setError(r.error);
      return false;
    }
    router.refresh();
    return true;
  }

  async function addPicked() {
    setBusy(true);
    setError("");
    const ids = [...picked];
    let added = 0;
    for (const studentId of ids) {
      const r = await request(`/api/org/classes/${classroomId}/members`, "POST", { studentId });
      if (!r.ok) {
        setError(added ? `${added} öğrenci eklendi; sonrakiler eklenemedi: ${r.error}` : r.error);
        break;
      }
      added++;
    }
    setBusy(false);
    setPicked(new Set(ids.slice(added)));
    if (added === ids.length) close();
    router.refresh();
  }

  function close() {
    setOpen(false);
    setQ("");
    setHome("");
    setPicked(new Set());
  }

  const toggle = (id: string) => setPicked((p) => {
    const n = new Set(p);
    if (n.has(id)) n.delete(id);
    else n.add(id);
    return n;
  });
  const allShown = matches.length > 0 && matches.every((m) => picked.has(m.id));

  const row = (s: Row, member: boolean) => (
    <li key={s.id} className="flex items-center gap-3 px-3.5 py-2">
      <Link href={`/kurum/ogrenciler/${s.id}`} className="min-w-0 flex-1 hover:text-brand-700">
        <span className="font-medium">{s.name}</span>
        <span className="num ml-2 text-[13px] text-lead">{s.studentNo}</span>
        {member && <span className="block text-[13px] text-lead">Ana {word}: {s.homeClass ?? "yok"}</span>}
      </Link>
      {member && !readOnly && (
        <button
          className="link-danger shrink-0"
          disabled={busy}
          onClick={() => confirm(`${s.name} ek üyelikten çıkarılsın mı? Ana ${word} değişmez.`) && send(`/api/org/classes/${classroomId}/members/${s.id}`, "DELETE")}
        >
          Çıkar
        </button>
      )}
    </li>
  );

  return (
    <section className="card">
      <div className="flex items-center justify-between border-b border-rule/70 px-3.5 py-2.5">
        <h2 className="card-title">
          Öğrenciler <span className="font-normal text-lead">({own.length + members.length})</span>
        </h2>
        {!readOnly && !open && <button className="text-sm font-medium text-brand-600" onClick={() => setOpen(true)}>+ Ek üye ekle</button>}
      </div>

      {open && (
        <div className="border-b border-rule/70 bg-paper/60 px-3.5 py-3">
          <p className="text-[13px] text-lead">
            Seçtiğiniz öğrenciler ana {word} değişmeden bu {word} için <b className="font-semibold text-graphite">ek üye</b> olur; buradaki derslere, yoklamaya ve
            değerlendirmelere de girer. Ana {word} ise öğrenci sayfasında “Öğrenci bilgilerini düzenle” bölümünden değiştirilir.
          </p>
          <div className="mt-2 flex flex-wrap gap-2">
            <input aria-label="Öğrenci ara (ad veya numara)" className="input min-w-40 flex-1" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Ad ya da numara ile ara" autoFocus />
            {homes.length > 1 && (
              <select aria-label={`Ana ${word}`} className="input w-auto" value={home} onChange={(e) => setHome(e.target.value)}>
                <option value="">Tüm {word === "sınıf" ? "sınıflar" : "öğrenciler"}</option>
                {homes.map((h) => <option key={h} value={h}>{h || `Ana ${word} yok`}</option>)}
              </select>
            )}
          </div>
          {matches.length > 0 ? (
            <>
              <div className="mt-2 flex items-center justify-between text-[13px]">
                <button type="button" className="font-medium text-brand-600" onClick={() => setPicked((p) => {
                  const n = new Set(p);
                  for (const m of matches) {
                    if (allShown) n.delete(m.id);
                    else n.add(m.id);
                  }
                  return n;
                })}>
                  {allShown ? "Görünenlerin seçimini kaldır" : `Görünen ${matches.length} öğrenciyi seç`}
                </button>
                <span className="text-lead">{picked.size} seçili</span>
              </div>
              <ul className="mt-1 max-h-72 divide-y divide-rule/70 overflow-y-auto rounded-md bg-surface ring-1 ring-rule">
                {matches.map((m) => (
                  <li key={m.id}>
                    <label className="flex cursor-pointer items-center gap-3 px-3 py-2 hover:bg-paper">
                      <input type="checkbox" checked={picked.has(m.id)} onChange={() => toggle(m.id)} />
                      <span className="min-w-0 flex-1">
                        <span className="font-medium">{m.name}</span>
                        <span className="num ml-2 text-[13px] text-lead">{m.studentNo}</span>
                      </span>
                      <span className="shrink-0 text-[13px] text-lead">{m.homeClass ?? `Ana ${word} yok`}</span>
                    </label>
                  </li>
                ))}
              </ul>
            </>
          ) : (
            <p className="mt-2 text-sm text-lead">{candidates.length ? "Eşleşen öğrenci yok." : "Eklenebilecek öğrenci yok; kurumdaki öğrencilerin hepsi zaten burada."}</p>
          )}
          <div className="mt-2 flex gap-2">
            <button className="btn-primary" disabled={busy || picked.size === 0} onClick={addPicked}>
              {busy ? "Ekleniyor…" : picked.size ? `Seçilen ${picked.size} öğrenciyi ekle` : "Öğrenci seçin"}
            </button>
            <button className="btn text-lead" onClick={close}>Kapat</button>
          </div>
        </div>
      )}
      {error && <p className="px-3.5 pt-2 text-sm text-red-700">{error}</p>}

      <div className="bg-paper/60 px-3.5 py-1.5 text-[12.5px] font-semibold text-lead">Ana {word} burası ({own.length})</div>
      <ul className="divide-y divide-rule/70">
        {own.map((s) => row(s, false))}
        {own.length === 0 && <li className="px-3.5 py-3 text-sm text-lead">Ana {word} burası olan öğrenci yok. Ana {word} öğrenci sayfasında “Öğrenci bilgilerini düzenle” bölümünden seçilir.</li>}
      </ul>
      <div className="border-t border-rule/70 bg-paper/60 px-3.5 py-1.5 text-[12.5px] font-semibold text-lead">
        Ek üyeler ({members.length}) <span className="font-normal">· başka {word === "sınıf" ? "sınıftan" : "yerden"} katılanlar</span>
      </div>
      <ul className="divide-y divide-rule/70">
        {members.map((s) => row(s, true))}
        {members.length === 0 && <li className="px-3.5 py-3 text-sm text-lead">Ek üye yok.{!readOnly && " “+ Ek üye ekle” ile listeden seçerek ekleyebilirsiniz."}</li>}
      </ul>
    </section>
  );
}
