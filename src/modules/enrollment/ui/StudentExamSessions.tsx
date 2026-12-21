import type { studentExamSessions } from "../internal/period-courses";

type Sessions = Awaited<ReturnType<typeof studentExamSessions>>;

const when = (startsAt: string) => {
  const [date, time] = startsAt.split("T");
  const [y, m, d] = date.split("-").map(Number);
  return `${new Date(Date.UTC(y, m - 1, d)).toLocaleDateString("tr-TR", { day: "numeric", month: "long", weekday: "long", timeZone: "UTC" })}, ${time}`;
};

/** Öğrencinin en son kayıt dönemindeki resmî sınav oturumları (AÖL sınav giriş belgesinden). */
export default function StudentExamSessions({ sessions }: { sessions: Sessions }) {
  const latest = sessions[0];
  if (!latest) return null;
  const current = sessions.filter((s) => s.academicYearId === latest.academicYearId && s.term === latest.term);
  return (
    <section id="resmi-sinav" className="space-y-2">
      <h2 className="text-lg font-semibold">
        Resmî sınav <span className="text-sm font-normal text-lead">· {latest.academicYear.year}–{latest.academicYear.year + 1}, {latest.term}. dönem · AÖL sınav giriş belgesinden</span>
      </h2>
      <div className="grid gap-3 md:grid-cols-2">
        {current.map((s) => (
          <div key={s.session} className="card space-y-1 p-3 text-sm">
            <p className="font-semibold">{s.session}. oturum · {when(s.startsAt)}</p>
            <p>{s.place}{s.district && <span className="text-lead"> · {s.district}</span>}</p>
            {(s.room || s.seat) && <p className="text-lead">Salon {s.room || "—"} · Sıra {s.seat || "—"}</p>}
            {!!s.courses.length && <p className="text-lead">{s.courses.map((c) => c.name).join(", ")}</p>}
          </div>
        ))}
      </div>
    </section>
  );
}
