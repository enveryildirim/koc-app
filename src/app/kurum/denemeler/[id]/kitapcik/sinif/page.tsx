import Link from "next/link";
import { notFound } from "next/navigation";
import { classroomsOf, listStudents } from "@/modules/enrollment/server";
import { requireUser } from "@/modules/identity/server";
import { examFormSpec, keyFor } from "@/modules/exams";
import { bookletOf, examScanCode, examSolutionToken, findExam } from "@/modules/exams/server";
import PaginatedBooklet, { type BookletSection } from "@/modules/exams/ui/PaginatedBooklet";
import FormSvg from "@/shared/omr/FormSvg";
import { qrMatrix } from "@/shared/omr/qr";
import PrintButton from "@/shared/ui/PrintButton";
import { Empty } from "@/shared/ui/kurum";
import { publicOrigin } from "@/shared/origin";

export const dynamic = "force-dynamic";

type SP = Promise<{
  class?: string;
  dagitim?: string;
  include?: string;
  sutun?: string;
  cift?: string;
  qr?: string;
}>;

/**
 * ÖSYM tarzı sınıf için kişiye özel toplu baskı:
 * Her öğrenciye adı/numarası basılı kapak (açıksa), kendi kitapçık türünde (A/B sırayla) kitapçık
 * ve kimlik şeritli + kitapçık türü işaretli kişisel optik form.
 */
export default async function Page({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: SP }) {
  const user = await requireUser();
  const ownerId = user.id;
  const { id } = await params;
  const sp = await searchParams;

  const exam = await findExam(ownerId, id);
  if (!exam) notFound();
  const worksheet = exam.purpose === "WORKSHEET";
  const hasItems = exam.secs.some((s) => s.items?.length);
  if (worksheet || !hasItems || exam.targetStudent) notFound();

  const classes = await classroomsOf(ownerId);
  const selectedClassId = sp.class === "all" ? "all" : classes.find((c) => c.id === sp.class)?.id ?? classes[0]?.id ?? "";
  const targetClasses = selectedClassId === "all" ? classes : classes.filter((c) => c.id === selectedClassId);

  const studentGroups = await Promise.all(
    targetClasses.map(async (cls) => ({
      cls,
      students: await listStudents(ownerId, { classroomId: cls.id, external: false }, "number"),
    })),
  );
  const roster = studentGroups.flatMap(({ cls, students }) =>
    students.map((st) => ({
      id: st.id,
      name: `${st.firstName} ${st.lastName}`,
      studentNo: st.studentNo,
      className: cls.name,
    })),
  );

  const letters = exam.letters as string[];
  const distribution = sp.dagitim && letters.includes(sp.dagitim) ? sp.dagitim : "sirali";
  const include = sp.include === "booklet" || sp.include === "form" ? sp.include : "both";
  const questionCount = exam.secs.reduce((t, s) => t + s.count, 0);
  const cols: 1 | 2 = sp.sutun === "1" || (sp.sutun !== "2" && questionCount <= 5) ? 1 : 2;
  const duplex = sp.cift === "1";
  const withQr = sp.qr !== "0";

  // Kullanılan tüm kitapçık türlerinin soru dizilerini tek seferde çek
  const usedLetters = distribution === "sirali" ? letters : [distribution];
  const bookletsByLetter = new Map<string, BookletSection[]>();
  await Promise.all(
    usedLetters.map(async (letter) => {
      const raw = await bookletOf(ownerId, exam.secs, letter);
      const mapped: BookletSection[] = raw.map((sec, si) => {
        const key = keyFor(exam.secs[si], letter);
        return {
          name: sec.name,
          questions: sec.questions.map((q, qi) =>
            q
              ? {
                  id: q.id,
                  widthMm: q.widthMm,
                  type: q.type,
                  content: q.content,
                  hasImage: q.hasImage,
                  answer: q.answer,
                  resolvedAnswer: key[qi]?.trim() || q.answer || "",
                }
              : null,
          ),
        };
      });
      bookletsByLetter.set(letter, mapped);
    }),
  );

  const origin = await publicOrigin();
  const solToken = withQr ? await examSolutionToken(ownerId, id) : null;
  const scanCode = examScanCode(exam);
  const settings = exam.printSettingsParsed;

  function link(patch: Record<string, string>) {
    const p = new URLSearchParams({
      class: selectedClassId || "all",
      dagitim: distribution,
      include,
      sutun: String(cols),
      cift: duplex ? "1" : "0",
      qr: withQr ? "1" : "0",
      ...patch,
    });
    return `/kurum/denemeler/${id}/kitapcik/sinif?${p}`;
  }

  const pill = (active: boolean) =>
    active ? "btn-primary px-3 py-1.5 text-xs" : "btn-secondary px-3 py-1.5 text-xs";

  return (
    <div>
      <style>{`
        @page { size: A4; margin: 0; }
        .booklet-a4-page { width: 210mm; height: 297mm; box-sizing: border-box; }
        .omr-sheet { width: 210mm; height: 297mm; }
        @media screen {
          .booklet-stage { container-type: inline-size; }
          @container (max-width: 818px) { .sinif-print-item { zoom: .8; } }
          @container (max-width: 660px) { .sinif-print-item { zoom: .62; } }
          @container (max-width: 518px) { .sinif-print-item { zoom: .48; } }
          @container (max-width: 406px) { .sinif-print-item { zoom: .4; } }
        }
        @media print {
          .booklet-a4-page, .omr-sheet { margin: 0 !important; box-shadow: none !important; break-after: page; page-break-after: always; }
          .sinif-student-bundle:last-child .booklet-a4-page:last-child,
          .sinif-student-bundle:last-child .omr-sheet:last-child { break-after: auto; page-break-after: auto; }
        }
      `}</style>

      <header className="no-print mb-5 space-y-3 border-b border-rule pb-4">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div className="min-w-0">
            <Link href={`/kurum/denemeler/${id}/kitapcik`} className="text-[13px] text-lead hover:text-graphite">
              ‹ Kitapçık ayarlarına dön
            </Link>
            <h1 className="mt-1 break-words text-2xl leading-tight font-semibold">
              {exam.name} · Sınıfa özel baskı
            </h1>
            <p className="mt-1 text-sm text-lead">
              {roster.length} öğrenci · Kayıtlı baskı ayarları kullanılır ({settings.cover ? "kapaklı" : "kapaksız"}, {cols === 2 ? "iki sütun" : "tek sütun"}).
            </p>
          </div>
          {roster.length > 0 && <PrintButton label={`${roster.length} öğrenciyi yazdır`} />}
        </div>

        <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-xs">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="font-medium text-lead">Sınıf:</span>
            {classes.length > 1 && (
              <Link href={link({ class: "all" })} className={pill(selectedClassId === "all")}>
                Tüm sınıflar
              </Link>
            )}
            {classes.map((c) => (
              <Link key={c.id} href={link({ class: c.id })} className={pill(selectedClassId === c.id)}>
                {c.name}
              </Link>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <span className="font-medium text-lead">Belgeler:</span>
            <Link href={link({ include: "both" })} className={pill(include === "both")}>Kitapçık + Optik</Link>
            <Link href={link({ include: "booklet" })} className={pill(include === "booklet")}>Yalnızca kitapçık</Link>
            <Link href={link({ include: "form" })} className={pill(include === "form")}>Yalnızca kişisel optik</Link>
          </div>

          {letters.length > 1 && (
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="font-medium text-lead">Kitapçık dağıtımı:</span>
              <Link href={link({ dagitim: "sirali" })} className={pill(distribution === "sirali")}>
                Sırayla ({letters.join("/")})
              </Link>
              {letters.map((l) => (
                <Link key={l} href={link({ dagitim: l })} className={pill(distribution === l)}>
                  Herkes {l}
                </Link>
              ))}
            </div>
          )}

          <div className="flex flex-wrap items-center gap-1.5">
            <Link href={link({ cift: duplex ? "0" : "1" })} className={pill(duplex)}>
              {duplex ? "✓ Çift taraflı (boş sayfa hizalı)" : "Çift taraflı hizala"}
            </Link>
          </div>
        </div>

        <p className="text-xs text-lead">
          Öğrenciler sınıf ve numara sırasıyla dizilir. Kişisel optik formlar kimlik şeridi ve kitapçık türü işaretli basılır; fotokopiyle çoğaltmayın. Yazdırırken A4, kenar boşluğu “yok” ve ölçek %100 seçin.
        </p>
      </header>

      {roster.length === 0 ? (
        <Empty>Seçili sınıfta öğrenci bulunamadı.</Empty>
      ) : (
        <div className="booklet-stage space-y-6 overflow-x-auto rounded-lg bg-paper px-3 py-4 print:contents">
          {roster.map((st, idx) => {
            const letter = distribution === "sirali" ? letters[idx % letters.length] : distribution;
            const sections = bookletsByLetter.get(letter) ?? [];
            const qrUrl = solToken ? `${origin}/cozum/${solToken}${letters.length > 1 ? `?k=${letter}` : ""}` : null;
            const formSpec = examFormSpec(exam.name, exam.type, exam.secs, letters, {
              studentNumber: exam.omrStudentNo,
              booklet: letter,
              examCode: scanCode,
              personal: {
                studentNo: st.studentNo,
                name: st.name,
                className: st.className,
                qr: qrMatrix(`${origin}/kurum/ogrenciler/${st.id}`),
              },
            });

            // Çift taraflı baskıda kitapçık çift sayfaya tamamlanır ki optik form ayrı bir kâğıtta başlasın,
            // optik formun arkasına da boş sayfa eklenir ki sonraki öğrencinin seti yeni kâğıttan başlasın.
            const padBookletOnly = duplex;

            return (
              <section key={st.id} className="sinif-student-bundle sinif-print-item space-y-4 print:space-y-0">
                <div className="no-print mx-auto flex w-[210mm] items-center justify-between rounded bg-surface px-3 py-1.5 text-xs ring-1 ring-rule">
                  <span className="font-semibold">
                    {idx + 1}. {st.name} · {st.studentNo} · {st.className}
                  </span>
                  {letters.length > 1 && <span className="rounded bg-brand-50 px-2 py-0.5 font-semibold text-brand-700">{letter} Kitapçığı</span>}
                </div>

                {include !== "form" && (
                  <PaginatedBooklet
                    institutionName={user.name}
                    examName={exam.name}
                    examDate={exam.date.toISOString()}
                    booklet={letter}
                    showBookletLetter={letters.length > 1}
                    worksheet={false}
                    sections={sections}
                    cols={cols}
                    settings={settings}
                    qrUrl={qrUrl}
                    student={st}
                    padToEvenPages={padBookletOnly}
                  />
                )}

                {include !== "booklet" && (
                  <>
                    <div className="paper omr-sheet mx-auto bg-white shadow-sm ring-1 ring-rule print:shadow-none print:ring-0">
                      <FormSvg info={formSpec} style={{ width: "210mm", height: "297mm", display: "block" }} />
                    </div>
                    {duplex && (
                      <div
                        className="booklet-a4-page hidden items-center justify-center bg-white text-xs text-black/40 print:flex"
                        aria-hidden="true"
                      >
                        Bu sayfa çift taraflı baskı için boş bırakılmıştır.
                      </div>
                    )}
                  </>
                )}
              </section>
            );
          })}
        </div>
      )}
    </div>
  );
}
