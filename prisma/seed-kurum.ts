/**
 * Örnek Kurum'un iki birimi için test verisi (kurum türleri planı, Aşama 2):
 * - Örnek Lise (Örgün lise): sınıflar, öğrenciler, LGS/TYT denemeleri, okul ve meslek dersleri, ödevler, program, yoklama.
 * - Örnek Dahili (Dahili ders): Seviye-1 ve Seviye-2 grupları, dinî dersler, hafta sonu programı, sözlüler, tahriri imtihan.
 * Dahili birimin öğrencileri lisedeki öğrencilerin bağımsız kopyalarıdır (aynı numara, ayrı kayıt); birimler veri paylaşmaz.
 * Bütün adlar kurgusaldır.
 */
import { PrismaClient } from "@prisma/client";
import { issueSecretToken } from "@/shared/secret-token";
import { EXAM_TYPES, gradeExam, LETTERS, makeBooklet, resolveScoring } from "../src/modules/exams/domain";
import { nationalHolidays, schoolYearOf } from "../src/modules/planning/calendar";
import { defaultPlanStart, layoutPlan, mondayOf, parsePlan } from "../src/modules/planning/plan";
import { addDays } from "../src/shared/date";
import { maxTotalOf } from "../src/modules/assessment/index";
import { SAMPLE_CURRICULUM } from "./sample-curriculum";
import { RUBRIC_PRESETS } from "./sample-rubrics";

/** Bağlantı anahtarları uygulamadaki gibi özet + şifreli kopya olarak yazılır (shared/secret-token). */
const linkToken = () => { const t = issueSecretToken(); return { tokenHash: t.hash, tokenSealed: t.sealed }; };
const parentToken = () => { const t = issueSecretToken(); return { parentTokenHash: t.hash, parentTokenSealed: t.sealed }; };

export const FIRST = [
  "Ahmet", "Ali", "Mehmet", "Yusuf", "Mustafa", "Ömer", "Emre", "Hasan", "Burak", "Hüseyin", "Can", "İbrahim", "Kerem", "Bilal",
  "Arda", "Hamza", "Mert", "Furkan", "Ozan", "Enes", "Yasin", "Berat", "Talha", "Eren", "Efe", "Abdullah", "Kaan", "Selim", "Alp", "Murat",
];
export const LAST = [
  "Yılmaz", "Kaya", "Demir", "Çelik", "Şahin", "Yıldız", "Yıldırım", "Öztürk", "Aydın", "Özdemir", "Arslan", "Doğan", "Kılıç",
  "Aslan", "Çetin", "Kara", "Koç", "Kurt", "Özkan", "Şimşek", "Polat", "Erdoğan", "Güneş", "Çakır",
];

export const pick = <T,>(a: T[]) => a[Math.floor(Math.random() * a.length)];
export const ymd = (d: Date) => d.toISOString().slice(0, 10);
export const daysAgo = (n: number) => {
  const d = new Date();
  d.setHours(10, 0, 0, 0);
  d.setDate(d.getDate() - n);
  return d;
};
export const phone = () =>
  `05${30 + Math.floor(Math.random() * 30)} ${100 + Math.floor(Math.random() * 900)} ${10 + Math.floor(Math.random() * 90)} ${10 + Math.floor(Math.random() * 90)}`;

/** Seed'deki bir öğrencinin kopyalanabilir bilgileri (dahili birime aktarım). */
export type SeedStudent = { id: string; studentNo: string; firstName: string; lastName: string; phone: string; parentName: string; parentPhone: string };
export type SeedClass = { id: string; name: string; students: SeedStudent[] };

/**
 * Yalnızca bu birimin verisi temizlenir: aynı veritabanındaki diğer birimlere dokunulmaz.
 * Kendi ownerId alanı olmayan tablolar üst kayıt üzerinden süzülür. Sıra, yabancı anahtarlara göre korunur.
 */
export async function clearUnit(prisma: PrismaClient, ownerId: string, opts: { questions?: boolean } = {}) {
  const own = { ownerId };
  await prisma.absenceNotice.deleteMany({ where: own });
  await prisma.termReportNote.deleteMany({ where: own });
  await prisma.levelDecision.deleteMany({ where: own });
  await prisma.periodExamDraft.deleteMany({ where: own });
  await prisma.setting.deleteMany({ where: own });
  await prisma.parentDispatch.deleteMany({ where: own });
  await prisma.curriculumTopic.deleteMany({ where: own });
  await prisma.lessonPlan.deleteMany({ where: own });
  await prisma.calendarEvent.deleteMany({ where: own });
  await prisma.attendance.deleteMany({ where: { session: own } });
  await prisma.lessonSession.deleteMany({ where: own });
  await prisma.scheduleSlot.deleteMany({ where: own });
  await prisma.course.deleteMany({ where: own });
  await prisma.classMember.deleteMany({ where: own });
  await prisma.accessLink.deleteMany({ where: own });
  await prisma.assessment.deleteMany({ where: own });
  await prisma.rubric.deleteMany({ where: own });
  await prisma.teacher.deleteMany({ where: own });
  await prisma.homeworkStatus.deleteMany({ where: { homework: own } });
  await prisma.homework.deleteMany({ where: own });
  await prisma.examResult.deleteMany({ where: { exam: own } });
  await prisma.exam.deleteMany({ where: own });
  await prisma.student.deleteMany({ where: own });
  await prisma.classroom.deleteMany({ where: own });
  // Eğitim yılı dönemleri, dönem dersleri ve resmî sonuçlarla birlikte silinir (sınıflardan sonra: sınıf yılı korur)
  await prisma.academicYear.deleteMany({ where: own });
  // Soru havuzu yalnızca örnek verinin kendi sorularını üreten birimlerde silinir (Örnek Lise'nin havuzu korunur)
  if (opts.questions) await prisma.questionItem.deleteMany({ where: own });
}

/** Son 7 haftanın yoklamaları: programdaki her ders için oturum ve sınıfın (ek üyeler dahil) yoklaması. */
export async function fillAttendance(
  prisma: PrismaClient,
  ownerId: string,
  studentsByClass: Map<string, { id: string }[]>,
  opts: { skip?: (teacherId: string, ago: number) => boolean; absentP: (studentId: string, ago: number) => number },
) {
  const allSlots = await prisma.scheduleSlot.findMany({ where: { ownerId } });
  for (let ago = 49; ago >= 1; ago--) {
    const d = daysAgo(ago);
    const dow = ((d.getDay() + 6) % 7) + 1;
    for (const slot of allSlots.filter((s) => s.dayOfWeek === dow)) {
      if (opts.skip?.(slot.teacherId, ago)) continue;
      const session = await prisma.lessonSession.create({
        data: {
          ownerId,
          slotId: slot.id,
          classroomId: slot.classroomId,
          teacherId: slot.teacherId,
          subject: slot.subject,
          lessonType: slot.lessonType,
          date: ymd(d),
          startTime: slot.startTime,
          endTime: slot.endTime,
        },
      });
      await prisma.attendance.createMany({
        data: studentsByClass.get(slot.classroomId)!.map((st) => {
          const r = Math.random();
          const absentP = opts.absentP(st.id, ago);
          const status = r < absentP ? "ABSENT" : r < absentP + 0.04 ? "LATE" : r < absentP + 0.06 ? "EXCUSED" : "PRESENT";
          return { sessionId: session.id, studentId: st.id, status };
        }),
      });
    }
  }
}

/** Takvim: resmî tatiller ve birimin kendi etkinlikleri. Yıllık planların atlayacağı tatilleri döndürür. */
export async function seedCalendar(prisma: PrismaClient, ownerId: string, extra: { kind: string; title: string; startDate: string; endDate: string; note?: string; classroomId?: string; parentVisible?: boolean }[]) {
  const year = schoolYearOf(ymd(daysAgo(0)));
  const events = [
    ...nationalHolidays(year).map((h) => ({ ownerId, kind: "HOLIDAY", title: h.title, startDate: h.date, endDate: h.date, parentVisible: true })),
    ...extra.map((e) => ({ ownerId, ...e })),
  ];
  await prisma.calendarEvent.createMany({ data: events });
  const holidays = events.filter((e) => e.kind === "HOLIDAY" && !("classroomId" in e && e.classroomId)).map((e) => ({ start: e.startDate, end: e.endDate }));
  return { year, holidays };
}

/** Yıllık plan: kaynak metinden haftalara yerleşir; `behind` kadar geride kalan konu işlenmemiş görünür. */
export async function seedPlan(
  prisma: PrismaClient,
  ownerId: string,
  cal: { year: number; holidays: { start: string; end: string }[] },
  pl: { classroomId: string; subject: string; behind: number; source: string },
) {
  const thisWeek = mondayOf(ymd(daysAgo(0)));
  const startDate = defaultPlanStart(cal.year);
  const slots = layoutPlan(parsePlan(pl.source).lines, startDate, cal.holidays);
  const plan = await prisma.lessonPlan.create({
    data: { ownerId, classroomId: pl.classroomId, subject: pl.subject, year: cal.year, startDate, source: pl.source },
  });
  const due = slots.filter((s) => s.endWeek < thisWeek);
  const doneUpTo = due.length - pl.behind;
  await prisma.planItem.createMany({
    data: slots.map((s, i) => ({
      planId: plan.id,
      order: s.order,
      topic: s.topic,
      week: s.week,
      endWeek: s.endWeek,
      doneDate: i < doneUpTo ? ymd(new Date(new Date(s.endWeek + "T12:00:00").getTime() + 3 * 86400000)) : null,
    })),
  });
}

type AssessDef = { cls: string; course: string; rubric: string; type: string; days: number[]; share: number; title?: string; plan?: boolean };

/**
 * Hazır cetveller ve son haftalardan değerlendirmeler. Sözlülerde sınıfın bir kısmı değerlendirilir
 * (sınıf sayfasında "değerlendirilmedi" uyarısı görünsün); her sınıftan bir öğrenci son notta düşer.
 */
export async function seedAssessments(prisma: PrismaClient, ownerId: string, classes: SeedClass[], defs: AssessDef[], minSkill = 0.45) {
  const rubricByName = new Map<string, { id: string; name: string; criteria: { name: string; max: number }[] }>();
  for (const p of RUBRIC_PRESETS) {
    const r = await prisma.rubric.create({ data: { ownerId, name: p.name, kind: p.kind, criteria: JSON.stringify(p.criteria) } });
    rubricByName.set(p.name, { id: r.id, name: p.name, criteria: p.criteria });
  }
  const assessSkill = new Map<string, number>();
  const skillOf = (id: string) => {
    if (!assessSkill.has(id)) assessSkill.set(id, minSkill + Math.random() * (0.95 - minSkill));
    return assessSkill.get(id)!;
  };
  const dropping = new Set(classes.flatMap((c) => c.students.slice(2, 3).map((s) => s.id)));
  for (const def of defs) {
    const cls = classes.find((c) => c.name === def.cls)!;
    const course = await prisma.course.findUnique({ where: { classroomId_name: { classroomId: cls.id, name: def.course } } });
    const rubric = rubricByName.get(def.rubric)!;
    const doneItems = def.plan
      ? (await prisma.planItem.findMany({ where: { plan: { classroomId: cls.id, subject: def.course }, doneDate: { not: null } }, orderBy: { order: "desc" } }))
      : [];
    for (const [k, ago] of def.days.entries()) {
      const item = doneItems[k] ?? null;
      const a = await prisma.assessment.create({
        data: {
          ownerId, courseId: course!.id, teacherId: course!.teacherId, date: ymd(daysAgo(ago)),
          title: def.title ?? item?.topic ?? def.rubric, type: def.type, rubricName: rubric.name,
          criteria: JSON.stringify(rubric.criteria), maxTotal: maxTotalOf(rubric.criteria),
          planItemId: item?.id ?? null, planTopic: item?.topic ?? "",
        },
      });
      const last = k === def.days.length - 1;
      const picked = cls.students.filter(() => Math.random() < def.share);
      // Uç değer demosu: Fizik ara sınavında bir öğrenci kâğıdı neredeyse boş vermiş (Takip → "Uç değer")
      const blank = def.title === "Fizik ara sınavı" ? picked[picked.length - 1]?.id : undefined;
      await prisma.assessmentScore.createMany({
        data: picked.map((st) => {
          if (st.id !== blank && Math.random() < 0.05) return { assessmentId: a.id, studentId: st.id, scores: "[]", absent: true };
          const p = st.id === blank ? 0.06 : Math.min(1, Math.max(0.1, skillOf(st.id) + (Math.random() - 0.5) * 0.2 - (dropping.has(st.id) && last ? 0.3 : 0)));
          const scores = rubric.criteria.map((c) => Math.round(c.max * Math.min(1, Math.max(0, p + (Math.random() - 0.5) * 0.15))));
          const total = scores.reduce((x, y) => x + y, 0);
          return { assessmentId: a.id, studentId: st.id, scores: JSON.stringify(scores), total, percent: Math.round((total * 1000) / maxTotalOf(rubric.criteria)) / 10, absent: false };
        }),
      });
    }
  }
}

/** Ödev ve öğrencilerin durumları; `markShare` kadarı işaretlenmiş, kalanı bekliyor. */
export async function seedHomework(prisma: PrismaClient, ownerId: string, classes: SeedClass[], defs: { cls: string; subject: string; title: string; dueAgo: number; markShare: number }[]) {
  for (const h of defs) {
    const c = classes.find((x) => x.name === h.cls)!;
    const due = daysAgo(h.dueAgo);
    due.setHours(23, 59, 0, 0);
    const hw = await prisma.homework.create({
      data: { ownerId, classroomId: c.id, subject: h.subject, title: h.title, description: "", assignedAt: daysAgo(h.dueAgo + 7), dueDate: due },
    });
    await prisma.homeworkStatus.createMany({
      data: c.students.map((st) => {
        const r = Math.random();
        const status = Math.random() >= h.markShare ? "PENDING" : r < 0.72 ? "DONE" : r < 0.85 ? "PARTIAL" : "NOT_DONE";
        return { homeworkId: hw.id, studentId: st.id, status };
      }),
    });
  }
}

/** Örnek Lise (Örgün lise). Dahili birime kopyalanacak sınıfları (9-A, 9-B, 10-A, 11-A) döndürür. */
export async function seedLise(prisma: PrismaClient, ownerId: string): Promise<SeedClass[]> {
  await clearUnit(prisma, ownerId);

  /* ----------------------------- Sınıflar & öğrenciler ----------------------------- */
  const classDefs = [
    { name: "8-A", level: "8" },
    { name: "8-B", level: "8" },
    { name: "12-A", level: "12" },
    { name: "12-B", level: "12" },
  ];
  const classes = [];
  let no = 1001;
  const used = new Set<string>();
  for (const c of classDefs) {
    const cls = await prisma.classroom.create({ data: { ownerId, ...c } });
    const count = 18 + Math.floor(Math.random() * 5);
    const rows = [];
    for (let i = 0; i < count; i++) {
      let fn: string, ln: string;
      do {
        fn = pick(FIRST);
        ln = pick(LAST);
      } while (used.has(fn + ln));
      used.add(fn + ln);
      rows.push({
        ownerId,
        classroomId: cls.id,
        studentNo: String(no++),
        firstName: fn,
        lastName: ln,
        phone: phone(),
        parentName: `${pick(FIRST)} ${ln}`,
        parentPhone: phone(),
      });
    }
    await prisma.student.createMany({ data: rows });
    classes.push({ ...cls, students: await prisma.student.findMany({ where: { classroomId: cls.id } }) });
  }
  // STS: kurum dışından sınava giren birkaç öğrenci
  await prisma.student.createMany({
    data: Array.from({ length: 4 }, (_, i) => ({
      ownerId,
      studentNo: String(9001 + i),
      firstName: pick(FIRST),
      lastName: pick(LAST),
      external: true,
    })),
  });

  // Her öğrencinin ders bazında "yeteneği" (sınav sonuçlarını tutarlı kılmak için)
  const skill = new Map<string, number>();
  const baseSkill = new Map<string, number>();
  // Başarı Skoru demosu: her sınıftan iki öğrenci son 3 haftada düşüşe geçer (net, devam, ödev birlikte).
  // Önceden ortanın üstünde oldukları için 4 hafta önceki skorları "iyi" ya da "izlenmeli" çıkar.
  const decliners = new Set(classes.flatMap((c) => [...c.students].sort(() => Math.random() - 0.5).slice(0, 2).map((st) => st.id)));
  for (const id of decliners) baseSkill.set(id, 0.62 + Math.random() * 0.15);
  const DECLINE_DAYS = 18;
  const sk = (studentId: string, section: string) => {
    if (!baseSkill.has(studentId)) baseSkill.set(studentId, 0.3 + Math.random() * 0.6);
    const k = studentId + section;
    if (!skill.has(k)) skill.set(k, Math.min(0.97, Math.max(0.1, baseSkill.get(studentId)! + (Math.random() - 0.5) * 0.3)));
    return skill.get(k)!;
  };

  /* ---------------------------------- Denemeler ---------------------------------- */
  // Bölüm başına konu (kazanım) listesi; sorulara sırayla blok blok dağıtılır.
  const TOPICS: Record<string, string[]> = {
    "Türkçe": ["Sözcükte anlam", "Cümlede anlam", "Paragraf", "Yazım ve noktalama", "Fiilimsiler", "Cümle türleri"],
    "Matematik": ["Çarpanlar ve katlar", "Üslü ifadeler", "Kareköklü ifadeler", "Veri analizi", "Olasılık", "Cebirsel ifadeler", "Doğrusal denklemler"],
    "Fen Bilimleri": ["Mevsimler ve iklim", "DNA ve genetik kod", "Basınç", "Madde ve endüstri", "Basit makineler"],
    "T.C. İnkılap Tarihi": ["Bir kahraman doğuyor", "Milli uyanış", "Ya istiklal ya ölüm"],
    "Din Kültürü": ["Kader inancı", "Zekât ve sadaka", "Din ve hayat"],
    "İngilizce": ["Friendship", "Teen life", "In the kitchen", "On the phone"],
    "Sosyal Bilimler": ["Tarih", "Coğrafya", "Felsefe", "Din kültürü"],
    "Temel Matematik": ["Temel kavramlar", "Sayı basamakları", "Bölme-bölünebilme", "Rasyonel sayılar", "Problemler", "Fonksiyonlar", "Geometri"],
    "Fizik": ["Kuvvet ve hareket", "Elektrik", "Dalgalar", "Optik"],
    "Kimya": ["Mol kavramı", "Kimyasal tepkimeler", "Asit-baz"],
    "Biyoloji": ["Hücre bölünmeleri", "Kalıtım", "Ekoloji"],
    "Genel": ["Genel"],
  };
  const topicsFor = (name: string, count: number) => {
    const list = TOPICS[name] ?? ["Genel"];
    return Array.from({ length: count }, (_, i) => list[Math.floor((i * list.length) / count)]);
  };
  // Konu bazında zorluk: bazı konular kurum genelinde zayıf olsun
  const topicDifficulty = new Map<string, number>();
  const diff = (topic: string) => {
    if (!topicDifficulty.has(topic)) topicDifficulty.set(topic, (Math.random() - 0.5) * 0.4);
    return topicDifficulty.get(topic)!;
  };
  // Bilişsel düzey: soru sırasına göre sabit bir desen; düzey zorluğu etkiler (bilgi kolay, analiz zor).
  const LEVEL_PATTERN = ["Bilgi", "Kavrama", "Bilgi", "Uygulama", "Kavrama", "Uygulama", "Analiz", "Kavrama", "Uygulama", "Analiz"];
  const LEVEL_SHIFT: Record<string, number> = { Bilgi: 0.12, Kavrama: 0.04, Uygulama: -0.06, Analiz: -0.16 };
  const levelsFor = (count: number) => Array.from({ length: count }, (_, i) => LEVEL_PATTERN[i % LEVEL_PATTERN.length]);
  const examDefs = [
    { name: "LGS Deneme 1", type: "LGS", level: "8", ago: 42 },
    { name: "LGS Deneme 2", type: "LGS", level: "8", ago: 28 },
    { name: "LGS Deneme 3", type: "LGS", level: "8", ago: 10 },
    { name: "TYT Deneme 1", type: "TYT", level: "12", ago: 35 },
    { name: "TYT Deneme 2", type: "TYT", level: "12", ago: 14 },
    { name: "AYT Sayısal Deneme 1", type: "AYT", level: "12", ago: 7 },
  ];
  for (const [ei, e] of examDefs.entries()) {
    const t = EXAM_TYPES[e.type];
    const sections = t.sections.map((s, si) => {
      const keyA = Array.from({ length: s.count }, () => LETTERS[Math.floor(Math.random() * t.choices)]).join("");
      const { key: keyB, order: bOrder } = makeBooklet(keyA, 7 + ei * 13 + si);
      return { name: s.name, count: s.count, keyA, keyB, bOrder, topics: topicsFor(s.name, s.count), levels: levelsFor(s.count) };
    });
    // Öğrenciler doğru anahtarla cevaplar; madde analizi demosu için LGS Deneme 3'te Matematik 5. sorunun
    // anahtarı kasıtlı olarak yanlış kaydedilir ("anahtar hatası olabilir" uyarısı).
    const truth = sections.map((s) => ({ keyA: s.keyA, keyB: s.keyB }));
    if (e.name === "LGS Deneme 3") {
      const s = sections[1];
      const wrong = LETTERS[(LETTERS.indexOf(s.keyA[4]) + 1) % t.choices];
      const j = s.bOrder.indexOf(4);
      s.keyA = s.keyA.slice(0, 4) + wrong + s.keyA.slice(5);
      s.keyB = s.keyB.slice(0, j) + wrong + s.keyB.slice(j + 1);
    }
    const scoring = resolveScoring(e.type, sections);
    const exam = await prisma.exam.create({
      data: { ownerId, name: e.name, type: e.type, date: daysAgo(e.ago), sections: JSON.stringify(sections), wrongPer: t.wrongPer },
    });
    const takers = classes.filter((c) => c.level === e.level).flatMap((c) => c.students);
    const rows = [];
    // Uç değer demosu: TYT Deneme 2'de sınava giren ilk öğrenci A kitapçığını çözüp formda B işaretlemiş
    // (gerçekte en sık görülen okuma hatası). Neti çok düşük çıkar; "Uç değerleri ayır" düğmesi onu ayırır.
    let mixUp = e.name === "TYT Deneme 2";
    for (const st of takers) {
      if (Math.random() < 0.06) continue; // sınava girmeyen
      const marked = mixUp ? "B" : Math.random() < 0.5 ? "A" : "B";
      const booklet = mixUp ? "A" : marked; // öğrencinin gerçekte çözdüğü kitapçık
      mixUp = false;
      let answers = "";
      for (const [si, s] of sections.entries()) {
        const key = booklet === "B" ? truth[si].keyB : truth[si].keyA;
        const drop = decliners.has(st.id) && e.ago <= DECLINE_DAYS ? 0.2 : 0;
        const base = sk(st.id, s.name) + (ei % 3) * 0.03 - drop; // denemeler ilerledikçe hafif gelişim
        for (let i = 0; i < s.count; i++) {
          const aIdx = booklet === "B" ? s.bOrder[i] : i;
          const topic = s.topics[aIdx];
          const p = Math.min(0.97, Math.max(0.05, base + diff(s.name + topic) + LEVEL_SHIFT[s.levels[aIdx]]));
          if (Math.random() < 0.12 * (1 - p)) answers += " ";
          else if (Math.random() < p) answers += key[i];
          else answers += LETTERS[Math.floor(Math.random() * t.choices)];
        }
      }
      const g = gradeExam(sections, answers, marked, t.wrongPer, scoring);
      rows.push({
        examId: exam.id,
        studentId: st.id,
        booklet: marked,
        answers,
        stats: JSON.stringify(g.stats),
        totalNet: g.totalNet,
        score: g.score,
        source: pick(["OMR", "OMR", "TXT"]),
      });
    }
    await prisma.examResult.createMany({ data: rows });
  }

  /* ----------------------------------- Ödevler ----------------------------------- */
  const hwDefs: Record<string, [string, string][]> = {
    "8": [
      ["Matematik", "Üslü ifadeler – 40 soru"],
      ["Türkçe", "Paragraf testi 1-3"],
      ["Fen Bilimleri", "DNA ve genetik kod – konu özeti"],
      ["İngilizce", "Unit 4 kelime çalışması"],
      ["Matematik", "Kareköklü ifadeler – 30 soru"],
    ],
    "12": [
      ["Temel Matematik", "Problemler fasikülü 1"],
      ["Türkçe", "Dil bilgisi – 50 soru"],
      ["Fizik", "Kuvvet ve hareket – test 4"],
      ["Kimya", "Mol kavramı tekrar"],
      ["Biyoloji", "Hücre bölünmeleri özet çıkarma"],
    ],
  };
  for (const c of classes) {
    for (const [i, [subject, title]] of hwDefs[c.level].entries()) {
      const assignedAgo = 36 - i * 9;
      const due = daysAgo(assignedAgo - 5);
      const hw = await prisma.homework.create({
        data: {
          ownerId,
          classroomId: c.id,
          subject,
          title,
          description: "Kitaptaki ilgili bölümleri çözüp bir sonraki derse getiriniz.",
          assignedAt: daysAgo(assignedAgo),
          dueDate: due,
        },
      });
      const past = due < new Date();
      await prisma.homeworkStatus.createMany({
        data: c.students.map((st) => {
          const p = baseSkill.get(st.id) ?? 0.6;
          const r = Math.random();
          // Çoğu öğrenci ödevini yapar; başarısı düşük olanlarda yapmama olasılığı artar
          const daysAgoDue = (Date.now() - due.getTime()) / 86400000;
          const done = decliners.has(st.id) && daysAgoDue <= DECLINE_DAYS ? 0.2 : 0.58 + p * 0.38;
          const status = !past ? "PENDING" : r < done ? "DONE" : r < done + 0.1 ? "PARTIAL" : "NOT_DONE";
          return { homeworkId: hw.id, studentId: st.id, status };
        }),
      });
    }
  }

  /* ---------------------------- Öğretmenler & program ---------------------------- */
  const teacherDefs = [
    ["Hüseyin Aksoy", "Türkçe"],
    ["Serkan Yalçın", "Matematik"],
    ["Doğan Kurt", "Fen Bilimleri"],
    ["Okan Er", "Sosyal Bilgiler"],
    ["Cengiz Tunç", "İngilizce"],
    ["Murat Sezer", "Fizik"],
    ["Volkan Ateş", "Kimya"],
    ["Levent Çınar", "Biyoloji"],
  ];
  const teachers: Record<string, string> = {};
  for (const [name, branch] of teacherDefs) {
    const t = await prisma.teacher.create({ data: { ownerId, name, branch } });
    teachers[branch] = t.id;
  }
  const plan: Record<string, [string, string][]> = {
    "8": [["Türkçe", "Türkçe"], ["Matematik", "Matematik"], ["Fen Bilimleri", "Fen Bilimleri"], ["İnkılap Tarihi", "Sosyal Bilgiler"], ["İngilizce", "İngilizce"]],
    "12": [["Türkçe", "Türkçe"], ["Matematik", "Matematik"], ["Fizik", "Fizik"], ["Kimya", "Kimya"], ["Biyoloji", "Biyoloji"]],
  };
  const times = [["16:00", "16:40"], ["16:50", "17:30"], ["17:40", "18:20"]];
  for (const [ci, c] of classes.entries()) {
    const lessons = plan[c.level];
    const slots = [];
    for (let day = 1; day <= 5; day++) {
      for (let ti = 0; ti < 2; ti++) {
        const [subject, branch] = lessons[(day + ti + ci) % lessons.length];
        const [startTime, endTime] = times[(ti + ci) % 3];
        slots.push({ ownerId, classroomId: c.id, teacherId: teachers[branch], subject, lessonType: "GRUP", dayOfWeek: day, startTime, endTime });
      }
    }
    const [subject, branch] = lessons[ci % lessons.length];
    slots.push({ ownerId, classroomId: c.id, teacherId: teachers[branch], subject, lessonType: "ETUT", dayOfWeek: 6, startTime: "10:00", endTime: "11:30" });
    await prisma.scheduleSlot.createMany({ data: slots });
  }


  /* ------------------------------ Ders takip demosu ------------------------------ */
  // Genel ders yapısı: okul, mesleki, dini, hazırlık ve etüt dersleri; etüt mesulleri; başka sınıftan katılanlar.
  // Bütün adlar kurgusaldır.

  // Mevcut sınıfların dersleri programdan çıkarılır (8. ve 12. sınıflar LGS / YKS hazırlık: denemeyle ölçülür)
  for (const c of classes) {
    const slots = await prisma.scheduleSlot.findMany({ where: { classroomId: c.id }, orderBy: { lessonType: "desc" } });
    const ids = new Map<string, string>();
    for (const sl of slots) {
      if (!ids.has(sl.subject)) {
        const course = await prisma.course.create({
          data: { ownerId, classroomId: c.id, name: sl.subject, kind: "PREP", teacherId: sl.teacherId },
        });
        ids.set(sl.subject, course.id);
      }
      await prisma.scheduleSlot.update({ where: { id: sl.id }, data: { courseId: ids.get(sl.subject) } });
    }
  }

  const mentorNames = ["Kemal Yurt", "Bekir Saran", "Tuncay Ilgaz", "Ercan Sevim", "Nihat Duru", "Hakan Toprak", "Orhan Bilge"];
  const mentor: Record<string, string> = {};
  for (const name of mentorNames) {
    const t = await prisma.teacher.create({ data: { ownerId, name, branch: "Etüt", role: "MENTOR" } });
    mentor[name] = t.id;
  }
  const staff: Record<string, string> = {};
  for (const [name, branch] of [
    ["Gökhan Ural", "Fizik"],
    ["Sedat Gül", "Coğrafya"],
    ["Ayhan Tekin", "Biyoloji"],
    ["Selim Akar", "Bilişim"],
    ["Cem Oral", "Bilişim"],
  ]) {
    const t = await prisma.teacher.create({ data: { ownerId, name, branch } });
    staff[name] = t.id;
  }
  const mentorOf: Record<string, string> = { "8-A": "Kemal Yurt", "8-B": "Kemal Yurt", "12-A": "Bekir Saran", "12-B": "Tuncay Ilgaz" };
  for (const c of classes) await prisma.classroom.update({ where: { id: c.id }, data: { mentorId: mentor[mentorOf[c.name]] } });

  type CourseDef = { name: string; kind: string; teacher: string; weekly: number; external?: boolean };
  const newClassDefs: { name: string; level: string; mentor: string; size: number; courses: CourseDef[] }[] = [
    { name: "9-A", level: "9", mentor: "Ercan Sevim", size: 18, courses: [] },
    { name: "9-B", level: "9", mentor: "Nihat Duru", size: 17, courses: [] },
    { name: "10-A", level: "10", mentor: "Hakan Toprak", size: 16, courses: [] },
    { name: "11-A", level: "11", mentor: "Orhan Bilge", size: 15, courses: [] },
  ];
  const common = (m: string): CourseDef[] => [
    { name: "Etüt", kind: "STUDY", teacher: m, weekly: 4 },
    { name: "Matematik", kind: "SCHOOL", teacher: m, weekly: 0, external: true },
  ];
  newClassDefs[0].courses = [
    { name: "Fizik", kind: "SCHOOL", teacher: "Gökhan Ural", weekly: 2 },
    { name: "Coğrafya", kind: "SCHOOL", teacher: "Sedat Gül", weekly: 2 },
    { name: "Biyoloji", kind: "SCHOOL", teacher: "Ayhan Tekin", weekly: 2 },
    { name: "Bilişim Teknolojileri", kind: "VOCATIONAL", teacher: "Selim Akar", weekly: 4 },
    ...common("Ercan Sevim"),
    { name: "Türkçe", kind: "SCHOOL", teacher: "Ercan Sevim", weekly: 0, external: true },
  ];
  newClassDefs[1].courses = [
    { name: "Fizik", kind: "SCHOOL", teacher: "Gökhan Ural", weekly: 2 },
    { name: "Coğrafya", kind: "SCHOOL", teacher: "Sedat Gül", weekly: 2 },
    { name: "Biyoloji", kind: "SCHOOL", teacher: "Ayhan Tekin", weekly: 2 },
    { name: "Bilişim Teknolojileri", kind: "VOCATIONAL", teacher: "Selim Akar", weekly: 4 },
    ...common("Nihat Duru"),
    { name: "Türkçe", kind: "SCHOOL", teacher: "Nihat Duru", weekly: 0, external: true },
  ];
  newClassDefs[2].courses = [
    { name: "Fizik", kind: "SCHOOL", teacher: "Gökhan Ural", weekly: 2 },
    { name: "Coğrafya", kind: "SCHOOL", teacher: "Sedat Gül", weekly: 2 },
    { name: "Biyoloji", kind: "SCHOOL", teacher: "Ayhan Tekin", weekly: 2 },
    { name: "Programlama", kind: "VOCATIONAL", teacher: "Selim Akar", weekly: 4 },
    ...common("Hakan Toprak"),
    { name: "Türkçe", kind: "SCHOOL", teacher: "Hakan Toprak", weekly: 0, external: true },
  ];
  newClassDefs[3].courses = [
    { name: "Web Tasarım", kind: "VOCATIONAL", teacher: "Cem Oral", weekly: 3 },
    { name: "Grafik", kind: "VOCATIONAL", teacher: "Cem Oral", weekly: 3 },
    { name: "Programlama", kind: "VOCATIONAL", teacher: "Selim Akar", weekly: 2 },
    { name: "Biyoloji", kind: "SCHOOL", teacher: "Ayhan Tekin", weekly: 2 },
    ...common("Orhan Bilge"),
    { name: "Türk Dili ve Edebiyatı", kind: "SCHOOL", teacher: "Orhan Bilge", weekly: 0, external: true },
  ];
  const teacherId = (name: string) => mentor[name] ?? staff[name];

  // Hafta içi 4 ders saati; sınıf ve öğretmen çakışmadan, aynı ders aynı güne iki kez düşmeden yerleştirilir
  const PERIODS = [["14:40", "15:20"], ["15:30", "16:10"], ["16:40", "17:20"], ["17:30", "18:10"]];
  const teacherBusy = new Set<string>();
  const extraClasses: (typeof classes)[number][] = [];
  let extraNo = 2001;
  for (const [ci, def] of newClassDefs.entries()) {
    const cls = await prisma.classroom.create({ data: { ownerId, name: def.name, level: def.level, mentorId: mentor[def.mentor] } });
    const rows = [];
    for (let i = 0; i < def.size; i++) {
      let fn: string, ln: string;
      do {
        fn = pick(FIRST);
        ln = pick(LAST);
      } while (used.has(fn + ln));
      used.add(fn + ln);
      rows.push({ ownerId, classroomId: cls.id, studentNo: String(extraNo++), firstName: fn, lastName: ln, phone: phone(), parentName: `${pick(FIRST)} ${ln}`, parentPhone: phone() });
    }
    await prisma.student.createMany({ data: rows });
    extraClasses.push({ ...cls, students: await prisma.student.findMany({ where: { classroomId: cls.id } }) });

    const classBusy = new Set<string>();
    const slots = [];
    for (const cd of def.courses) {
      const course = await prisma.course.create({
        data: { ownerId, classroomId: cls.id, name: cd.name, kind: cd.kind, teacherId: teacherId(cd.teacher), external: cd.external ?? false },
      });
      const days = new Set<number>();
      for (let n = 0; n < cd.weekly; n++) {
        let placed = false;
        for (const sameDayOk of [false, true]) {
          for (let k = 0; k < 5 && !placed; k++) {
            const day = ((ci + n * 2 + k) % 5) + 1;
            if (!sameDayOk && days.has(day)) continue;
            for (let p = 0; p < PERIODS.length && !placed; p++) {
              const key = `${day}-${p}`;
              if (classBusy.has(key) || teacherBusy.has(`${cd.teacher}-${key}`)) continue;
              classBusy.add(key);
              teacherBusy.add(`${cd.teacher}-${key}`);
              days.add(day);
              slots.push({
                ownerId, classroomId: cls.id, teacherId: teacherId(cd.teacher), courseId: course.id, subject: cd.name,
                lessonType: cd.kind === "STUDY" ? "ETUT" : "GRUP", dayOfWeek: day, startTime: PERIODS[p][0], endTime: PERIODS[p][1],
              });
              placed = true;
            }
          }
          if (placed) break;
        }
      }
    }
    await prisma.scheduleSlot.createMany({ data: slots });
  }


  // Kişisel giriş linkleri: etüt mesulleri ve yeni öğretmenler (Ders programı → Öğretmenler'den kopyalanır)
  for (const [name, id] of [...Object.entries(mentor), ...Object.entries(staff)]) {
    await prisma.accessLink.create({
      data: { ownerId, teacherId: id, name, role: mentor[name] ? "MENTOR" : "TEACHER", ...linkToken() },
    });
  }
  // Eksik giriş örneği: bu öğretmenlerin son günlerdeki bazı derslerinin yoklaması alınmamış olsun
  const lateEntry = new Set([staff["Selim Akar"], staff["Gökhan Ural"], mentor["Ercan Sevim"]]);

  /* ------------------------- Son 7 haftanın yoklamaları ------------------------- */
  const studentsByClass = new Map([...classes, ...extraClasses].map((c) => [c.id, c.students]));
  const absentProne = new Set(
    [...classes, ...extraClasses]
      .flatMap((c) => c.students)
      .filter(() => Math.random() < 0.12)
      .map((s) => s.id),
  );
  await fillAttendance(prisma, ownerId, studentsByClass, {
    skip: (teacherId, ago) => ago <= 5 && lateEntry.has(teacherId) && Math.random() < 0.6,
    absentP: (id, ago) => (decliners.has(id) && ago <= DECLINE_DAYS ? 0.3 : absentProne.has(id) ? 0.25 : 0.04),
  });

  /* ------------------------------ Veli karnesi ------------------------------ */
  // 8-A'nın ilk yarısına bağlantı paylaşılmış, bir kısmı veli tarafından açılmış olsun; birkaç öğrenciye görüş yazılsın.
  const notes = [
    "Derslere düzenli katılıyor, deneme netlerinde istikrarlı bir yükseliş var. Paragraf sorularında süre yönetimine çalışmasını öneriyoruz.",
    "Matematikte belirgin gelişme gösterdi. Ödevlerini zamanında teslim etmesi için evde takip etmenizi rica ederiz.",
    "Son haftalarda devamsızlığı arttı; kendisiyle görüştük. Ev ile iş birliği yaparak devamını sağlayalım.",
  ];
  const first = classes[0].students.slice(0, Math.ceil(classes[0].students.length / 2));
  for (const [i, st] of first.entries()) {
    const shared = new Date(Date.now() - (3 + i) * 3600000);
    await prisma.student.update({
      where: { id: st.id },
      data: {
        ...parentToken(),
        parentSharedAt: shared,
        parentViewedAt: i % 3 === 0 ? null : new Date(shared.getTime() + 40 * 60000),
        parentNote: notes[i] ?? "",
      },
    });
  }
  // Haftalık veli raporu: 8-A'da geçen haftanın raporu ilk altı veliye WhatsApp ile gönderilmiş.
  const lastWeek = addDays(mondayOf(ymd(daysAgo(0))), -7);
  await prisma.parentDispatch.createMany({
    data: first.slice(0, 6).map((st, i) => ({
      ownerId,
      studentId: st.id,
      weekStart: lastWeek,
      channel: "WHATSAPP",
      // Bu haftanın Pazartesi sabahı gönderilmiş; velilerin bir kısmı bugün açmış (parentViewedAt).
      sentAt: new Date(`${addDays(lastWeek, 7)}T09:${String(10 + i * 3).padStart(2, "0")}:00`),
    })),
  });

  /* ---------------------------------- Takvim ---------------------------------- */
  const day = (n: number) => ymd(daysAgo(-n));
  const cal = await seedCalendar(prisma, ownerId, [
    { kind: "MEETING", title: "Veli toplantısı", startDate: day(9), endDate: day(9), note: "18:30, konferans salonu", parentVisible: true },
    { kind: "EXAM", title: "LGS kurum denemesi", startDate: day(16), endDate: day(16), classroomId: classes[0].id, parentVisible: true },
    { kind: "EXAM", title: "LGS kurum denemesi", startDate: day(16), endDate: day(16), classroomId: classes[1].id, parentVisible: true },
    { kind: "EVENT", title: "Üniversite tanıtım gezisi", startDate: day(23), endDate: day(23), classroomId: classes[2].id, parentVisible: true },
    { kind: "HOLIDAY", title: "Ara tatil (örnek)", startDate: mondayOf(day(28)), endDate: addDays(mondayOf(day(28)), 4), parentVisible: true },
    { kind: "MEETING", title: "Öğretmenler kurulu", startDate: day(2), endDate: day(2) },
  ]);

  /* ------------------------------ Yıllık ders planları ------------------------------ */
  const byName = (n: string) => extraClasses.find((c) => c.name === n)!.id;
  const PLANS: { cls: number; classroomId?: string; subject: string; behind: number; source: string }[] = [
    {
      cls: -1,
      classroomId: byName("9-A"),
      subject: "Bilişim Teknolojileri",
      behind: 0,
      source: "Bilgisayar sistemleri ve donanım | 2\nİşletim sistemleri | 2\nDosya yönetimi\nBilgi güvenliği ve dijital vatandaşlık | 2\nKelime işlemci | 2\nHesap tablosu | 3\nSunu hazırlama | 2\nAlgoritma ve akış şeması | 3\nBlok tabanlı programlama | 3\nProje haftası | 2",
    },
    {
      cls: -1,
      classroomId: byName("10-A"),
      subject: "Programlama",
      behind: 2,
      source: "Programlama ortamının kurulumu\nDeğişkenler ve veri türleri | 2\nOperatörler\nKoşul yapıları | 2\nDöngüler | 3\nDiziler | 2\nFonksiyonlar | 3\nNesne tabanlı programlamaya giriş | 3\nHata ayıklama\nDönem projesi | 3",
    },
    {
      cls: 0,
      subject: "Matematik",
      behind: 0,
      source: "Çarpanlar ve Katlar | 3\nÜslü İfadeler | 3\nKareköklü İfadeler | 4\n+ Kareköklü ifadelerde problemler\nVeri Analizi | 2\nBasit Olayların Olma Olasılığı | 2\nCebirsel İfadeler ve Özdeşlikler | 3\nDoğrusal Denklemler | 3\nEşitsizlikler | 2\nÜçgenler | 3\nEşlik ve Benzerlik | 2\nDönüşüm Geometrisi | 2\nGeometrik Cisimler | 3\nGenel tekrar ve LGS denemeleri | 4",
    },
    {
      cls: 1,
      subject: "Matematik",
      behind: 2,
      source: "Çarpanlar ve Katlar | 3\nÜslü İfadeler | 3\nKareköklü İfadeler | 4\n+ Kareköklü ifadelerde problemler\nVeri Analizi | 2\nBasit Olayların Olma Olasılığı | 2\nCebirsel İfadeler ve Özdeşlikler | 3\nDoğrusal Denklemler | 3\nEşitsizlikler | 2\nÜçgenler | 3\nEşlik ve Benzerlik | 2\nDönüşüm Geometrisi | 2\nGeometrik Cisimler | 3\nGenel tekrar ve LGS denemeleri | 4",
    },
    {
      cls: 0,
      subject: "Türkçe",
      behind: 0,
      source: "Sözcükte Anlam | 2\nCümlede Anlam | 2\nParagrafta Anlam | 3\nFiilimsiler | 2\nCümlenin Ögeleri | 2\nFiillerde Çatı | 2\nCümle Türleri | 2\nYazım Kuralları | 2\nNoktalama İşaretleri | 2\nSöz Sanatları | 1\nMetin Türleri | 2\nAnlatım Bozuklukları | 2\nSözel Mantık ve Görsel Okuma | 3",
    },
    {
      cls: 2,
      subject: "Fizik",
      behind: 1,
      source: "Çembersel Hareket | 3\nBasit Harmonik Hareket | 2\nDalga Mekaniği | 3\nAtom Fiziğine Giriş ve Radyoaktivite | 3\nModern Fizik | 3\nModern Fiziğin Teknolojideki Uygulamaları | 2\nAYT genel tekrar | 6",
    },
  ];
  for (const pl of PLANS) {
    await seedPlan(prisma, ownerId, cal, { classroomId: pl.classroomId ?? classes[pl.cls].id, subject: pl.subject, behind: pl.behind, source: pl.source });
  }

  // Örnek müfredat (8. sınıf, 12. sınıf fizik, TYT); konu adları yukarıdaki plan ve deneme konularıyla uyumlu
  const orderInSet = new Map<string, number>();
  await prisma.curriculumTopic.createMany({
    data: SAMPLE_CURRICULUM.map((r) => {
      const k = r.subject + "|" + r.grade;
      const order = orderInSet.get(k) ?? 0;
      orderInSet.set(k, order + 1);
      return { ...r, ownerId, order };
    }),
  });

  /* --------------------------- Sözlü / yazılı / uygulama --------------------------- */
  await seedAssessments(prisma, ownerId, extraClasses, [
    { cls: "9-A", course: "Bilişim Teknolojileri", rubric: "Proje / uygulama", type: "PRACTICE", days: [24, 10], share: 1 },
    { cls: "9-A", course: "Matematik", rubric: "Yazılı (100 puan)", type: "WRITTEN", days: [12], share: 1, title: "Okul 1. yazılı" },
    { cls: "10-A", course: "Fizik", rubric: "Yazılı (100 puan)", type: "WRITTEN", days: [15], share: 1, title: "Fizik ara sınavı" },
    { cls: "11-A", course: "Web Tasarım", rubric: "Proje / uygulama", type: "PRACTICE", days: [8], share: 1, title: "Kişisel web sayfası projesi" },
    { cls: "9-B", course: "Coğrafya", rubric: "Bilgi sözlüsü", type: "ORAL", days: [16], share: 0.5 },
  ]);

  /* ------------------------------ Yeni sınıfların ödevleri ------------------------------ */
  await seedHomework(prisma, ownerId, extraClasses, [
    { cls: "9-A", subject: "Bilişim Teknolojileri", title: "Algoritma ve akış şeması çalışma kağıdı", dueAgo: 3, markShare: 0.6 },
    { cls: "10-A", subject: "Programlama", title: "Döngüler: 10 alıştırma", dueAgo: 8, markShare: 1 },
  ]);

  return extraClasses;
}


/**
 * Örnek Dahili (Dahili ders): lisedeki öğrencilerin bir kısmı hafta sonu dinî derslere de gelir. Dahili birimde ayrı ve
 * bağımsız kayıtlardır (aynı numara); "Başka birimden ekle" ile aktarılmış gibi. Seviye-1: 9-A ve 9-B; Seviye-2: 10-A ve
 * 11-A'nın ilk sekizer öğrencisi.
 */
export async function seedDahili(prisma: PrismaClient, ownerId: string, lise: SeedClass[]) {
  await clearUnit(prisma, ownerId);
  const from = (name: string) => lise.find((c) => c.name === name)!.students;

  /* ------------------------------ Hocalar ve gruplar ------------------------------ */
  const teachers: Record<string, string> = {};
  for (const [name, branch, role] of [
    ["Mahmut Kara", "Din Eğitimi", "TEACHER"],
    ["Yasin Er", "Din Eğitimi", "TEACHER"],
    ["Ercan Sevim", "Etüt", "MENTOR"],
    ["Hakan Toprak", "Etüt", "MENTOR"],
  ]) {
    const t = await prisma.teacher.create({ data: { ownerId, name, branch, role } });
    teachers[name] = t.id;
    await prisma.accessLink.create({ data: { ownerId, teacherId: t.id, name, role, ...linkToken() } });
  }

  const WEEKEND = [["09:00", "09:40"], ["09:50", "10:30"], ["10:40", "11:20"], ["11:30", "12:10"], ["13:30", "14:10"], ["14:20", "15:00"], ["15:10", "15:50"]];
  const groupDefs: { name: string; level: string; mentor: string; students: SeedStudent[]; courses: [string, string][]; periods: number[] }[] = [
    {
      name: "SEVİYE-1", level: "Seviye-1", mentor: "Ercan Sevim", students: [...from("9-A"), ...from("9-B")],
      courses: [["Kur'ân-ı Kerîm", "Mahmut Kara"], ["İlmihal", "Yasin Er"], ["İslam Tarihi", "Yasin Er"]],
      periods: [4, 5, 6],
    },
    {
      name: "SEVİYE-2", level: "Seviye-2", mentor: "Hakan Toprak", students: [...from("10-A").slice(0, 8), ...from("11-A").slice(0, 8)],
      courses: [["Kur'ân-ı Kerîm", "Mahmut Kara"], ["Tecvid", "Mahmut Kara"], ["İlmihal", "Yasin Er"], ["Kitâbet", "Yasin Er"]],
      periods: [0, 1, 2, 3],
    },
  ];
  const groups: SeedClass[] = [];
  for (const g of groupDefs) {
    const cls = await prisma.classroom.create({ data: { ownerId, name: g.name, level: g.level, mentorId: teachers[g.mentor] } });
    await prisma.student.createMany({
      data: g.students.map(({ studentNo, firstName, lastName, phone, parentName, parentPhone }) => ({
        ownerId, classroomId: cls.id, studentNo, firstName, lastName, phone, parentName, parentPhone,
      })),
    });
    groups.push({ id: cls.id, name: g.name, students: await prisma.student.findMany({ where: { classroomId: cls.id }, orderBy: { studentNo: "asc" } }) });
    const slots = [];
    for (const [i, [name, t]] of g.courses.entries()) {
      const course = await prisma.course.create({ data: { ownerId, classroomId: cls.id, name, kind: "RELIGIOUS", teacherId: teachers[t] } });
      for (const day of [6, 7]) {
        // Aynı hoca aynı saatte iki derse girmesin diye Pazar sıralar kaydırılır
        const p = g.periods[day === 6 ? i : (i + 2) % g.courses.length];
        slots.push({ ownerId, classroomId: cls.id, teacherId: teachers[t], courseId: course.id, subject: name, lessonType: "GRUP", dayOfWeek: day, startTime: WEEKEND[p][0], endTime: WEEKEND[p][1] });
      }
    }
    await prisma.scheduleSlot.createMany({ data: slots });
  }

  /* ------------------------------ Yoklama, takvim, plan ------------------------------ */
  const absentProne = new Set(groups.flatMap((c) => c.students).filter(() => Math.random() < 0.1).map((s) => s.id));
  await fillAttendance(prisma, ownerId, new Map(groups.map((c) => [c.id, c.students])), {
    skip: (teacherId, ago) => ago <= 5 && teacherId === teachers["Mahmut Kara"] && Math.random() < 0.6,
    absentP: (id) => (absentProne.has(id) ? 0.25 : 0.05),
  });
  const day = (n: number) => ymd(daysAgo(-n));
  const cal = await seedCalendar(prisma, ownerId, [
    { kind: "MEETING", title: "Veli toplantısı (dahili)", startDate: day(12), endDate: day(12), note: "Cumartesi 13:00", parentVisible: true },
    { kind: "EXAM", title: "Seviye-2 şifâhî imtihan", startDate: day(19), endDate: day(19), classroomId: groups[1].id, parentVisible: true },
  ]);
  await seedPlan(prisma, ownerId, cal, {
    classroomId: groups[1].id,
    subject: "Tecvid",
    behind: 1,
    source: "Tecvidin tarifi, mevzuu ve gayesi\nKıraat imamı ve râvîsi\nMedd-i tabiî\nMedd-i muttasıl\nMedd-i munfasıl\nMedd-i lâzım\nMedd-i ârız\nGenel tekrar ve ara kontrol\nTenvin ve nûn-u sâkin: ihfâ\nİzhar\nİklâb\nİdğâm-ı mea'l-ğunne\nİdğâm-ı bilâ ğunne\nİdğâm-ı misleyn ve mütecâniseyn\nİdğâm-ı mütekâribeyn\nİdğâm-ı şemsiyye ve izhar-ı kameriyye\nKalkale\nHükmü'r-râ\nLafzatullah, zamir ve sekte\nGenel tekrar ve şifâhî imtihan | 2",
  });

  /* ------------------------------ Şifâhî ve tahriri ------------------------------ */
  await seedAssessments(prisma, ownerId, groups, [
    { cls: "SEVİYE-2", course: "Kur'ân-ı Kerîm", rubric: "Kur'an okuma", type: "ORAL", days: [27, 20, 13, 6], share: 0.6 },
    { cls: "SEVİYE-2", course: "Tecvid", rubric: "Bilgi sözlüsü", type: "ORAL", days: [24, 10], share: 0.7, plan: true },
    { cls: "SEVİYE-1", course: "Kur'ân-ı Kerîm", rubric: "Kur'an okuma", type: "ORAL", days: [20, 6], share: 0.5 },
    { cls: "SEVİYE-1", course: "İslam Tarihi", rubric: "Bilgi sözlüsü", type: "ORAL", days: [16], share: 0.5 },
  ], 0.6);

  // Okuyucu (FMT) örneği: notes/ornek-fmt.txt ile birebir; 3 bölüm, A/B kitapçık (B'de her bölümün sırası ters), biçim kayıtlı.
  // Sonuç yok; dosya "Okuyucu dosyası (TXT)" sekmesinden yüklenerek denenir (öğrenci no 2001–2020, Seviye-1).
  const fmtSecs = [
    { name: "İlmihal", count: 15, keyA: "DDABCBBACABBDAC" },
    { name: "Siyer-i Nebî", count: 10, keyA: "BCBBCBDAAB" },
    { name: "Hadîs-i Şerîf", count: 10, keyA: "BADADBBBAD" },
  ].map((x) => ({ ...x, keyB: [...x.keyA].reverse().join(""), bOrder: Array.from({ length: x.count }, (_, j) => x.count - 1 - j) }));
  const ilmihal = await prisma.course.findUnique({ where: { classroomId_name: { classroomId: groups[0].id, name: "İlmihal" } } });
  await prisma.exam.create({
    data: {
      ownerId, name: "Ara kontrol imtihanı (FMT örneği)", type: "SERBEST", date: daysAgo(1), sections: JSON.stringify(fmtSecs),
      bookletB: true, booklets: 2, wrongPer: 0, courseId: ilmihal?.id ?? null,
      readerFormat: JSON.stringify({ nameStart: 7, nameLen: 20, noStart: 1, noLen: 6, bookletStart: 31, sectionStarts: [32, 52, 72] }),
    },
  });

  await seedHomework(prisma, ownerId, groups, [
    { cls: "SEVİYE-2", subject: "Kitâbet", title: "Etkinlik 12–14", dueAgo: -4, markShare: 0 },
    { cls: "SEVİYE-1", subject: "İlmihal", title: "Abdest ve namaz bölümü tekrar", dueAgo: 6, markShare: 0.9 },
  ]);
}
