import Link from "next/link";
import FilterPanel from "@/shared/ui/FilterPanel";
import DroppedFilters from "./_tabs/DroppedFilters";
import { classroomsOf, listStudents } from "@/modules/enrollment/server";
import { examResults, listExams } from "@/modules/exams/server";
import { EXAM_TYPES, fmtDate, fmtNet, round2 } from "@/modules/exams";
import { Empty, th, td } from "@/shared/ui/kurum";
import ExportButton from "@/shared/ui/ExportButton";

const avg = (a: number[]) => (a.length ? round2(a.reduce((s, x) => s + x, 0) / a.length) : 0);

/**
 * Analiz → Birleştirilmiş karne: aynı türdeki birden fazla denemeyi birlikte değerlendirir. İki görünüm: seçili sınavların öğrenci
 * ortalamaları ve bir sınıfın deneme deneme karnesi. (Eskiden /kurum/denemeler/birlesik; o adres buraya yönlenir.)
 */
export default async function Combined({ ownerId, view, type: askedType, examIds, classId: askedClassId, year, periodHref }: { ownerId: string; year?: { id: string; startsOn: string; endsOn: string } | null; view?: string; type?: string; examIds?: string | string[]; classId: string; periodHref?: string }) {
  const tab = view === "class" ? "class" : "selected";
  const allExams = (await listExams(ownerId, "asc", year)).filter((exam) => !exam.targetStudentId && !exam.personalization);
  const types = [...new Set(allExams.map((e) => e.type))];
  const examType = askedType && types.includes(askedType) ? askedType : types[0];
  const exams = allExams.filter((e) => e.type === examType);
  const picked = ([] as string[]).concat(examIds ?? []).filter((id) => exams.some((e) => e.id === id));
  const selected = picked.length ? exams.filter((e) => picked.includes(e.id)) : exams;
  const classes = await classroomsOf(ownerId, { academicYearId: year?.id });
  const classId = classes.find((c) => c.id === askedClassId)?.id ?? "";
  const askedExams = ([] as string[]).concat(examIds ?? []);
  const dropped = [
    ...(askedType && askedType !== examType ? ["sınav türü"] : []),
    ...(askedExams.length > picked.length ? [`${askedExams.length - picked.length} deneme`] : []),
    ...(askedClassId && !classId ? ["sınıf"] : []),
  ];

  const q = (p: Record<string, string | string[]>) => {
    const u = new URLSearchParams({ tab: "combined", year: year?.id ?? "all" });
    const all = { view: tab, type: examType ?? "", ...(classId ? { class: classId } : {}), exam: picked, ...p };
    for (const [k, v] of Object.entries(all)) ([] as string[]).concat(v).forEach((x) => x && u.append(k, x));
    return `/kurum/analiz?${u}`;
  };
  const chip = (on: boolean) => (on ? "btn-primary px-3 py-1.5 text-xs" : "btn-secondary px-3 py-1.5 text-xs");
  const header = (
    <div className="no-print mb-4 flex flex-wrap items-center gap-2">
      <Link href={q({ view: "selected" })} className={chip(tab === "selected")}>Seçili sınavlar ortalaması</Link>
      <Link href={q({ view: "class" })} className={chip(tab === "class")}>Sınıf birleştirilmiş karne</Link>
      <span className="text-sm text-lead">Aynı türdeki birden fazla denemeyi birlikte değerlendirin. Puanlar tahminidir.</span>
    </div>
  );
  if (!examType || exams.length === 0) return <>{header}<Empty>Seçilen yıllarda ortak deneme kaydı yok. {periodHref && <Link href={periodHref} className="underline">Dönem denemelerini gör</Link>}</Empty></>;

  // Bölüm adları (sıralı birleşim)
  const sectionNames: string[] = [];
  for (const e of selected) for (const s of e.secs) if (!sectionNames.includes(s.name)) sectionNames.push(s.name);

  const results = await examResults(ownerId, selected.map((e) => e.id));
  const secIndex = new Map(selected.map((e) => [e.id, e.secs.map((s) => s.name)]));
  const netsOf = (r: (typeof results)[number]) => {
    const st = JSON.parse(r.stats) as { net: number }[];
    const names = secIndex.get(r.examId);
    // Sonuçlar yalnızca seçili denemelerden istendiği için her zaman bulunur.
    if (!names) throw new Error(`Deneme sonucu seçili denemelere ait değil: ${r.examId}`);
    return sectionNames.map((n) => {
      const i = names.indexOf(n);
      return i >= 0 ? st[i]?.net ?? 0 : null;
    });
  };

  const className = classes.find((c) => c.id === classId)?.name;
  const filters = (
    <div className="mb-4 space-y-2">
    <DroppedFilters items={dropped} />
    <FilterPanel summary={`${EXAM_TYPES[examType]?.label ?? examType} · ${className ?? "Tüm sınıflar"} · ${picked.length ? `${picked.length} seçili deneme` : `tüm ${exams.length} deneme`}`}>
    <form className="card space-y-3 p-4" action="/kurum/analiz">
      <input type="hidden" name="tab" value="combined" />
      <input type="hidden" name="year" value={year?.id ?? "all"} />
      <input type="hidden" name="view" value={tab} />
      <div className="flex flex-wrap items-end gap-3">
        <div>
          <label className="label" htmlFor="combined-type">Sınav türü</label>
          <select id="combined-type" name="type" defaultValue={examType} className="input w-auto">
            {types.map((t) => (
              <option key={t} value={t}>{EXAM_TYPES[t]?.label ?? t}</option>
            ))}
          </select>
        </div>
        <div>
          <label className="label" htmlFor="combined-class">Sınıf</label>
          <select id="combined-class" name="class" defaultValue={classId} className="input w-auto">
            {tab === "selected" && <option value="">Tüm sınıflar</option>}
            {tab === "class" && <option value="">— Sınıf seçin —</option>}
            {classes.map((c) => (
              <option key={c.id} value={c.id}>{c.name}</option>
            ))}
          </select>
        </div>
        <button className="btn-primary">Uygula</button>
      </div>
      <div>
        <div className="label">Dahil edilecek denemeler <span className="font-normal text-lead">{picked.length ? `(${picked.length} seçili)` : `(tüm ${exams.length} deneme)`}</span></div>
        <div className="flex flex-wrap gap-2">
          {exams.map((e) => (
            <label key={e.id} className="flex items-center gap-1.5 rounded-lg bg-paper px-3 py-1.5 text-sm ring-1 ring-rule">
              <input type="checkbox" name="exam" value={e.id} defaultChecked={picked.includes(e.id)} className="accent-brand-600" />
              {e.name} <span className="text-xs text-lead">{fmtDate(e.date)}</span>
            </label>
          ))}
        </div>
      </div>
    </form>
    </FilterPanel>
    </div>
  );

  /* ------------------------- Seçili sınavlar ortalaması ------------------------- */
  if (tab === "selected") {
    const byStudent = new Map<string, (typeof results)[number][]>();
    for (const r of results) {
      if (classId && r.student.classroomId !== classId) continue;
      byStudent.set(r.studentId, [...(byStudent.get(r.studentId) ?? []), r]);
    }
    const rows = [...byStudent.values()]
      .map((list) => {
        const st = list[0].student;
        const nets = list.map(netsOf);
        return {
          id: st.id,
          no: st.studentNo,
          name: `${st.firstName} ${st.lastName}`,
          cls: st.classroom?.name ?? (st.external ? "Kurum dışı" : "—"),
          count: list.length,
          sections: sectionNames.map((_, i) => avg(nets.map((n) => n[i]).filter((x): x is number => x !== null))),
          net: avg(list.map((r) => r.totalNet)),
          score: avg(list.map((r) => r.score)),
        };
      })
      .sort((a, b) => b.score - a.score || b.net - a.net);
    return (
      <>
        {header}
        {filters}
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <p className="text-sm text-lead">
            {selected.length} deneme · {rows.length} öğrenci. Ortalamalar öğrencinin girdiği denemeler üzerinden hesaplanır.
          </p>
          <ExportButton
            fileName={`Seçili sınavlar ortalaması - ${examType}`}
            headers={["Sıra", "No", "Ad Soyad", "Sınıf", "Girdiği", ...sectionNames.map((n) => `${n} ort. net`), "Ort. net", "Ort. puan"]}
            rows={rows.map((r, i) => [i + 1, r.no, r.name, r.cls, r.count, ...r.sections, r.net, r.score])}
          />
        </div>
        {rows.length === 0 ? (
          <Empty>Seçimle eşleşen sonuç yok.</Empty>
        ) : (
          <div className="card overflow-x-auto">
            <table className="w-full text-xs">
              <thead className="bg-paper">
                <tr>
                  <th className={th}>Sıra</th>
                  <th className={th}>No</th>
                  <th className={`${th} pin`}>Ad Soyad</th>
                  <th className={th}>Sınıf</th>
                  <th className={`${th} text-right`}>Girdiği</th>
                  {sectionNames.map((n) => (
                    <th key={n} className={`${th} text-right`}>{n}</th>
                  ))}
                  <th className={`${th} text-right`}>Ort. net</th>
                  <th className={`${th} text-right`}>Ort. puan</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-rule/70">
                {rows.map((r, i) => (
                  <tr key={r.id} className="hover:bg-paper">
                    <td className={`${td} font-bold`}>{i + 1}</td>
                    <td className={`${td} num`}>{r.no}</td>
                    <td className={`${td} pin`}>
                      <Link className="font-medium hover:text-brand-600" href={`/kurum/ogrenciler/${r.id}/birlesik?type=${examType}`}>{r.name}</Link>
                    </td>
                    <td className={td}>{r.cls}</td>
                    <td className={`${td} text-right ${r.count < selected.length ? "text-amber-700" : ""}`}>{r.count}/{selected.length}</td>
                    {r.sections.map((v, j) => (
                      <td key={j} className={`${td} text-right tabular-nums`}>{fmtNet(v)}</td>
                    ))}
                    <td className={`${td} text-right text-sm font-bold tabular-nums`}>{fmtNet(r.net)}</td>
                    <td className={`${td} text-right tabular-nums`}>{fmtNet(r.score)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </>
    );
  }

  /* ------------------------- Sınıf birleştirilmiş karne ------------------------- */
  const cls = classes.find((c) => c.id === classId);
  if (!cls) return <>{header}{filters}<Empty>Bir sınıf seçin.</Empty></>;

  const perExam = selected.map((e) => {
    const all = results.filter((r) => r.examId === e.id);
    const mine = all.filter((r) => r.student.classroomId === cls.id);
    const nets = mine.map(netsOf);
    return {
      exam: e,
      n: mine.length,
      sections: sectionNames.map((_, i) => avg(nets.map((x) => x[i]).filter((x): x is number => x !== null))),
      net: avg(mine.map((r) => r.totalNet)),
      score: avg(mine.map((r) => r.score)),
      kurumNet: avg(all.map((r) => r.totalNet)),
    };
  });
  const students = await listStudents(ownerId, { classroomId: cls.id }, "number");
  const matrix = students
    .map((st) => {
      const nets = selected.map((e) => results.find((r) => r.examId === e.id && r.studentId === st.id)?.totalNet ?? null);
      const taken = nets.filter((x): x is number => x !== null);
      return { st, nets, avg: avg(taken), trend: taken.length >= 2 ? round2(taken[taken.length - 1] - taken[0]) : null };
    })
    .sort((a, b) => b.avg - a.avg);

  return (
    <>
      {header}
      {filters}
      <div className="hidden print:block">
        <h1 className="text-xl font-bold">{cls.name} – {EXAM_TYPES[examType]?.label ?? examType} Birleştirilmiş Karne</h1>
      </div>
      <div className="mb-2 flex items-center justify-between">
        <h2 className="card-title">{cls.name} · deneme bazında sınıf ortalamaları</h2>
        <ExportButton
          fileName={`${cls.name} birleştirilmiş karne - ${examType}`}
          headers={["Deneme", "Tarih", "Katılım", ...sectionNames, "Sınıf ort. net", "Kurum ort. net", "Ort. puan"]}
          rows={perExam.map((p) => [p.exam.name, fmtDate(p.exam.date), p.n, ...p.sections, p.net, p.kurumNet, p.score])}
        />
      </div>
      <div className="card mb-6 overflow-x-auto">
        <table className="w-full text-xs">
          <thead className="bg-paper">
            <tr>
              <th className={`${th} pin`}>Deneme</th>
              <th className={th}>Tarih</th>
              <th className={`${th} text-right`}>Katılım</th>
              {sectionNames.map((n) => (
                <th key={n} className={`${th} text-right`}>{n}</th>
              ))}
              <th className={`${th} text-right`}>Sınıf net</th>
              <th className={`${th} text-right`}>Kurum net</th>
              <th className={`${th} text-right`}>Ort. puan</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-rule/70">
            {perExam.map((p, i) => {
              const prev = perExam[i - 1];
              return (
                <tr key={p.exam.id}>
                  <td className={`${td} pin font-medium`}>
                    <Link href={`/kurum/denemeler/${p.exam.id}?class=${cls.id}`} className="hover:text-brand-600">{p.exam.name}</Link>
                  </td>
                  <td className={`${td} text-lead`}>{fmtDate(p.exam.date)}</td>
                  <td className={`${td} text-right`}>{p.n}</td>
                  {p.sections.map((v, j) => (
                    <td key={j} className={`${td} text-right tabular-nums`}>{fmtNet(v)}</td>
                  ))}
                  <td className={`${td} text-right text-sm font-bold tabular-nums`}>
                    {fmtNet(p.net)}
                    {prev && <span className={`ml-1 text-[10px] ${p.net >= prev.net ? "text-emerald-700" : "text-red-700"}`}>{p.net >= prev.net ? "▲" : "▼"}</span>}
                  </td>
                  <td className={`${td} text-right tabular-nums ${p.net >= p.kurumNet ? "text-emerald-700" : "text-red-700"}`}>{fmtNet(p.kurumNet)}</td>
                  <td className={`${td} text-right tabular-nums`}>{fmtNet(p.score)}</td>
                </tr>
              );
            })}
            <tr className="border-t-2 border-graphite bg-paper font-semibold">
              <td className={`${td} pin`} colSpan={3}>Ortalama</td>
              {sectionNames.map((_, j) => (
                <td key={j} className={`${td} text-right tabular-nums`}>{fmtNet(avg(perExam.map((p) => p.sections[j])))}</td>
              ))}
              <td className={`${td} text-right tabular-nums`}>{fmtNet(avg(perExam.map((p) => p.net)))}</td>
              <td className={`${td} text-right tabular-nums`}>{fmtNet(avg(perExam.map((p) => p.kurumNet)))}</td>
              <td className={`${td} text-right tabular-nums`}>{fmtNet(avg(perExam.map((p) => p.score)))}</td>
            </tr>
          </tbody>
        </table>
      </div>

      <div className="mb-2 flex items-center justify-between">
        <h2 className="card-title">Öğrenci bazında toplam netler</h2>
        <ExportButton
          fileName={`${cls.name} öğrenci netleri - ${examType}`}
          headers={["No", "Ad Soyad", ...selected.map((e) => e.name), "Ortalama", "Değişim (ilk→son)"]}
          rows={matrix.map((m) => [m.st.studentNo, `${m.st.firstName} ${m.st.lastName}`, ...m.nets, m.avg, m.trend])}
        />
      </div>
      <div className="card overflow-x-auto">
        <table className="w-full text-xs">
          <thead className="bg-paper">
            <tr>
              <th className={th}>No</th>
              <th className={`${th} pin`}>Ad Soyad</th>
              {selected.map((e) => (
                <th key={e.id} className={`${th} text-right`}>{e.name}</th>
              ))}
              <th className={`${th} text-right`}>Ortalama</th>
              <th className={`${th} text-right`}>Değişim</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-rule/70">
            {matrix.map((m) => (
              <tr key={m.st.id}>
                <td className={`${td} num`}>{m.st.studentNo}</td>
                <td className={`${td} pin`}>
                  <Link className="font-medium hover:text-brand-600" href={`/kurum/ogrenciler/${m.st.id}/birlesik?type=${examType}`}>{m.st.firstName} {m.st.lastName}</Link>
                </td>
                {m.nets.map((n, j) => (
                  <td key={j} className={`${td} text-right tabular-nums`}>{n === null ? <span className="text-amber-700">girmedi</span> : fmtNet(n)}</td>
                ))}
                <td className={`${td} text-right font-bold tabular-nums`}>{fmtNet(m.avg)}</td>
                <td className={`${td} text-right tabular-nums ${m.trend === null ? "" : m.trend >= 0 ? "text-emerald-700" : "text-red-700"}`}>
                  {m.trend === null ? "—" : `${m.trend >= 0 ? "▲" : "▼"} ${fmtNet(Math.abs(m.trend))}`}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}
