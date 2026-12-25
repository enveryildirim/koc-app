import { useMemo, useReducer, useState } from "react";
import { useRouter } from "next/navigation";
import { send } from "@/shared/ui/request";
import { useLeaveWarning } from "@/shared/ui/useLeaveWarning";
import { isOptical, opticalLetter, QUESTION_TYPES, type QuestionType } from "@/modules/question-bank";
import { levelKey, sameSubject } from "@/modules/catalog";
import { ymd } from "@/shared/date";
import { choicesFor, EXAM_TYPES, LETTERS } from "../domain";
import { bankTopicKey, bankTopicName, fold, gradeName, haystack, PAGE, pickByDifficulty, pickByTopic, shuffle, type CourseOpt, type Filter, type Item, type SimilarMap } from "./bankExam";
import { initSections, sectionsReducer } from "./bankExamSections";
import type { StudentExamCourse, StudentExamSetup } from "./studentExamTopics";

export type BankExamBuilderProps = {
  items: Item[];
  similar?: SimilarMap;
  /** "ders<TAB>konu" → müfredattaki sırası; konu süzgeci bu sırayla dizilir, müfredatta olmayanlar sonda (alfabetik) */
  topicRank?: Record<string, number>;
  /** Havuzdaki sınıf / seviye değerleri, sınıf sırasıyla */
  grades?: string[];
  /** Hazır seçim (ör. yanlışlardan tekrar): sections varsa ders bölümleri korunur; worksheet ise çalışma kağıdı olarak açılır */
  preset?: { items: string[]; sections?: { name: string; items: string[] }[]; name: string; worksheet: boolean };
  courses?: CourseOpt[];
  initialCourse?: string;
  studentSetup?: StudentExamSetup;
  /** Var olan denemenin sorularını düzenleme: bilgileri ve bölümleriyle açılır, kaydedince deneme güncellenir */
  edit?: { id: string; name: string; type: string; date: string; booklets: number; purpose: string; courseId: string; sections: { name: string; items: string[] }[] };
  /** Sunulan sınav şablonları (birimin türünden); verilmezse hepsi */
  examTypes?: string[];
};

/** Havuzdan deneme kurucusunun bütün durumu, türetilmiş değerleri ve işlemleri. */
export function useBankExamBuilder({ items: initial, similar = {}, topicRank = {}, grades = [], courses = [], initialCourse = "", preset, edit, studentSetup, examTypes }: BankExamBuilderProps) {
  const router = useRouter();
  const [items, setItems] = useState(initial);
  const byId = useMemo(() => new Map(items.map((q) => [q.id, q])), [items]);
  const subjects = useMemo(() => [...new Set(items.map((q) => q.subject))].sort((a, b) => a.localeCompare(b, "tr")), [items]);

  const [meta, setMeta] = useState(
    edit
      ? { name: edit.name, type: edit.type, date: edit.date, booklets: edit.booklets, purpose: edit.purpose, courseId: edit.courseId }
      : {
          name: preset?.name ?? "",
          type: "SERBEST",
          date: ymd(),
          booklets: 1,
          purpose: preset?.worksheet ? "WORKSHEET" : "EXAM",
          courseId: initialCourse,
        },
  );
  const worksheet = meta.purpose === "WORKSHEET";
  const [{ secs, active }, dispatch] = useReducer(sectionsReducer, { edit, preset }, initSections);
  // Süzgecin ilk hâli: seçili dersin dersi ve sınıf düzeyi; yoksa açılan sorularınki (hepsi aynıysa); havuzda tek ders varsa o ders
  const courseFilter = (c: CourseOpt | undefined) => ({
    subject: c ? (subjects.find((x) => x === c.subject) ?? subjects.find((x) => sameSubject(c.subject, x)) ?? "") : "",
    grade: c && grades.includes(c.level) ? c.level : "",
  });
  const [f, setF] = useState<Filter>(() => {
    const fromCourse = courseFilter(courses.find((c) => c.id === (edit?.courseId ?? initialCourse)));
    const opened = (edit ? edit.sections.flatMap((x) => x.items) : (preset?.items ?? [])).map((id) => byId.get(id)).filter((q) => !!q);
    const only = (vals: string[]) => (vals.length && vals.every((v) => v === vals[0]) ? vals[0] : "");
    return {
      subject: fromCourse.subject || only(opened.map((q) => q.subject)) || (subjects.length === 1 ? subjects[0] : ""),
      grade: fromCourse.grade || only(opened.map((q) => q.grade)),
      topic: "",
      difficulty: "",
      q: "",
      unused: false,
      unseen: true,
      hideAdded: false,
    };
  });
  const filter = (patch: Partial<Filter>) => {
    setF((x) => ({ ...x, ...patch }));
    setShown(PAGE);
  };
  // Derse bağlı sınavda o sınıfın daha önce gördüğü sorular varsayılan olarak gizlenir
  const course = courses.find((c) => c.id === meta.courseId);
  const room = course?.classroomId ?? "";
  const [shown, setShown] = useState(PAGE);
  const [mix, setMix] = useState({ 1: 0, 2: 0, 3: 0 } as Record<number, number>);
  const [busy, setBusy] = useState(false);
  const [preview, setPreview] = useState(false);
  /** Yan panelde büyük gösterilen soru ve önceki / sonraki ile gezilen liste */
  const [reading, setReading] = useState<{ id: string; ids: string[] } | null>(null);
  /** Oluşturulan sınav: yönlendirme gecikirse (ör. geliştirme sunucusu sayfayı derlerken) bağlantı da gösterilir */
  const [created, setCreated] = useState<string | null>(null);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  // Seçilen sorular (düzenlemede deneme bilgileri de) açılıştakinden farklıysa çıkarken sorulur
  const work = JSON.stringify([secs.filter((s) => edit || s.items.length).map((s) => [s.name, s.items]), edit && meta]);
  const [initialWork] = useState(work);
  const [done, setDone] = useState(false);
  useLeaveWarning(!done && work !== initialWork, "Seçtiğiniz sorular kaydedilmedi. Sayfadan çıkarsanız seçim silinir. Çıkılsın mı?");

  const sec = secs[active] ?? secs[0];
  const secOffsets = useMemo(() => {
    let offset = 0;
    return secs.map((s) => {
      const start = offset;
      offset += s.items.length;
      return start;
    });
  }, [secs]);
  const secOffset = secOffsets[active] ?? 0;
  const chosen = useMemo(() => new Set(secs.flatMap((s) => s.items)), [secs]);
  const allowed = LETTERS.slice(0, choicesFor(meta.type));
  // Seçilen sorunun denemedeki yeri ("Matematik 3") ve aynı denemedeki aynı / benzer soruları
  const where = useMemo(
    () => new Map(secs.flatMap((s, si) => s.items.map((id, i) => [id, `${s.name} ${secOffsets[si] + i + 1}`] as const))),
    [secs, secOffsets],
  );
  const clashes = (id: string) => (similar[id] ?? []).filter((h) => h.id !== id && chosen.has(h.id));
  const nearChosen = (id: string) => {
    const c = clashes(id);
    return c.find((h) => h.kind === "same") ?? c[0];
  };
  // Çiftler bir kez sayılır
  const pairs = useMemo(() => {
    const seen = new Set<string>();
    const out = { same: 0, sibling: 0 };
    for (const id of chosen)
      for (const h of similar[id] ?? []) {
        const k = [id, h.id].sort().join("|");
        if (h.id === id || !chosen.has(h.id) || seen.has(k)) continue;
        seen.add(k);
        out[h.kind]++;
      }
    return out;
  }, [chosen, similar]);

  // base: zorluk dışındaki süzgeçlere uyanlar (otomatik seçim zorluğu kendisi böler); pool: ekranda gösterilen (eklenenler işaretli kalır)
  // anyTopic: konu dışındaki süzgeçlere uyanlar (konulara göre otomatik seçim konuyu kendisi böler)
  const anyTopic = useMemo(() => {
    const needle = fold(f.q.trim());
    return items.filter(
      (q) =>
        (worksheet || isOptical(q.type)) &&
        (!f.subject || q.subject === f.subject) &&
        (!f.grade || q.grade === f.grade) &&
        (!f.unused || q.uses === 0) &&
        (!room || !f.unseen || !q.classIds.includes(room)) &&
        (!needle || haystack(q).includes(needle)),
    );
  }, [items, f.subject, f.grade, f.unused, f.unseen, f.q, worksheet, room]);
  const base = useMemo(() => (f.topic ? anyTopic.filter((q) => bankTopicKey(q) === f.topic) : anyTopic), [anyTopic, f.topic]);
  const pool = useMemo(
    () => base.filter((q) => (!f.difficulty || q.difficulty === Number(f.difficulty)) && (!f.hideAdded || !chosen.has(q.id))),
    [base, f.difficulty, f.hideAdded, chosen],
  );
  const addedInPool = pool.filter((q) => chosen.has(q.id)).length;
  // Otomatik seçimin adayları: süzgece uyan, henüz eklenmemiş sorular
  const avail = useMemo(() => base.filter((q) => !chosen.has(q.id)), [base, chosen]);
  const availBy = (d: number) => avail.filter((q) => q.difficulty === d).length;
  const availSubjects = new Set(avail.map((q) => q.subject)).size;
  // Otomatik seçim iki türlü: zorluğa göre (kolay / orta / zor sayısı) ya da konulara göre (her konudan kaç soru)
  const [autoMode, setAutoMode] = useState<"difficulty" | "topic">("difficulty");
  const [perTopic, setPerTopic] = useState<Record<string, number>>({});
  const [everyTopic, setEveryTopic] = useState(2);
  const availTopic = useMemo(() => anyTopic.filter((q) => !chosen.has(q.id)), [anyTopic, chosen]);
  const gradeChoices = grades.filter((g) => g === f.grade || items.some((q) => q.grade === g && (!f.subject || q.subject === f.subject)));
  const seenByRoom = room ? items.filter((q) => !chosen.has(q.id) && q.classIds.includes(room)).length : 0;
  // Sınavda optikle okunamayan sorular havuzda gösterilmez; kaç tane olduğu söylenir
  const hiddenOpen = worksheet ? 0 : items.filter((q) => !isOptical(q.type)).length;
  // Konular müfredat sırasıyla (ders seçili değilse ders ders); müfredatta olmayanlar dersin sonunda, alfabetik
  const topicEntries = useMemo(() => {
    const seen = new Map<string, { key: string; topic: string; subject: string; grade: string; linked: boolean; rank: number }>();
    const labels = new Map<string, number>();
    for (const q of items) {
      const key = bankTopicKey(q);
      if (!key || (f.subject && q.subject !== f.subject) || (f.grade && q.grade !== f.grade) || seen.has(key)) continue;
      const topic = bankTopicName(q);
      const label = `${q.subject}\t${topic}`;
      seen.set(key, { key, topic, subject: q.subject, grade: q.grade, linked: !!q.curriculumTopicId, rank: topicRank[label] ?? Infinity });
      labels.set(label, (labels.get(label) ?? 0) + 1);
    }
    return [...seen.values()]
      .map((row) => (labels.get(`${row.subject}\t${row.topic}`) ?? 0) > 1
        ? { ...row, topic: `${row.topic} (${row.linked ? gradeName(row.grade) : "Kazanım bağı yok"})` }
        : row)
      .sort((a, b) => a.subject.localeCompare(b.subject, "tr") || a.rank - b.rank || a.topic.localeCompare(b.topic, "tr"));
  }, [items, f.subject, f.grade, topicRank]);
  const topicChoices = topicEntries;
  const scope = [
    f.subject || "tüm dersler",
    f.grade ? gradeName(f.grade) : "tüm sınıflar",
    autoMode === "difficulty" && (topicChoices.find((row) => row.key === f.topic)?.topic || "tüm konular"),
    f.unused && "hiç kullanılmamış",
    room && f.unseen && course && `${course.classroomName} görmedi`,
    f.q.trim() && `“${f.q.trim()}” geçen`,
  ].filter(Boolean);
  // Ders seçili değilken konu listesi ders başlıkları altında gruplanır (dersler birbirine karışmasın)
  const topicGroups = useMemo(() => {
    const g = new Map<string, typeof topicEntries>();
    for (const row of topicEntries) {
      let list = g.get(row.subject);
      if (!list) g.set(row.subject, (list = []));
      list.push(row);
    }
    return [...g.entries()];
  }, [topicEntries]);
  // Konulara göre seçimin satırları: süzgece uyan, henüz eklenmemiş soru sayısı ve denemeye eklenmiş olanlar
  const topicCounts = useMemo(() => {
    const counts = new Map(topicChoices.map((row) => [row.key, { key: row.key, topic: row.topic, avail: 0, added: 0 }]));
    for (const q of availTopic) {
      const row = counts.get(bankTopicKey(q));
      if (row) row.avail++;
    }
    for (const id of chosen) {
      const q = byId.get(id);
      const row = q && counts.get(bankTopicKey(q));
      if (row) row.added++;
    }
    return [...counts.values()];
  }, [topicChoices, availTopic, chosen, byId]);
  const topicRows = topicCounts.filter((row) => row.avail || row.added || perTopic[row.key]);
  const want = autoMode === "topic"
    ? topicRows.reduce((total, row) => total + (perTopic[row.key] || 0), 0)
    : (mix[1] || 0) + (mix[2] || 0) + (mix[3] || 0);

  const add = (ids: string[]) => dispatch({ type: "add", ids });
  /** Soruyu hangi bölümdeyse oradan çıkarır. */
  const remove = (id: string) => dispatch({ type: "remove", id });
  /** Bölüme geçiş: bölümün adı bir dersin adıysa (ör. LGS'de "Matematik") havuz o derse geçer. */
  function selectSection(i: number) {
    dispatch({ type: "select", index: i });
    const subjectCourse = studentSetup?.courses.find((c) => c.name === secs[i].name);
    if (subjectCourse) return filterForStudentCourse(subjectCourse);
    const match = subjects.find((x) => sameSubject(secs[i].name, x));
    if (match && match !== f.subject) filter({ subject: match, topic: "" });
  }
  const move = (i: number, d: number) => dispatch({ type: "move", index: i, delta: d });
  const renameSection = (name: string) => dispatch({ type: "rename", name });
  const clearSection = () => dispatch({ type: "clear" });
  const deleteSection = () => dispatch({ type: "deleteSection" });

  function filterForStudentCourse(course: StudentExamCourse) {
    const subject = subjects.find((s) => sameSubject(s, course.subject)) ?? course.subject;
    const grade = grades.find((g) => levelKey(g) === levelKey(course.grade)) ?? "";
    filter({ subject, grade, topic: "", difficulty: "", q: "", unused: false });
  }

  function addStudentCourseSections(additions: { course: StudentExamCourse; ids: string[] }[]) {
    if (!additions.length) return;
    dispatch({ type: "addCourseSections", additions: additions.map(({ course, ids }) => ({ name: course.name, ids })) });
    filterForStudentCourse(additions[0].course);
  }

  /** Yeni bölüm: havuzda seçili ders varsa ve o adla bölüm yoksa dersin adı, yoksa "Bölüm N". */
  function addSection() {
    dispatch({ type: "addSection", subject: f.subject });
  }

  function changeType(type: string) {
    if (chosen.size && !confirm("Sınav türü değişirse bölümler ve seçilen sorular sıfırlanır. Devam edilsin mi?")) return;
    setMeta({ ...meta, type });
    dispatch({ type: "changeType", examType: type });
  }

  function changeCourse(courseId: string) {
    const c = courses.find((x) => x.id === courseId);
    setMeta({ ...meta, courseId });
    // Ders seçilince havuz o derse ve sınıfın düzeyine geçer
    const cf = courseFilter(c);
    if (cf.subject || cf.grade) filter({ subject: cf.subject || f.subject, grade: cf.grade || f.grade, topic: "" });
  }

  /** Zorluk dağılımıyla rastgele seçim; önce hiç kullanılmamış sorular. */
  function randomFill() {
    const { picked, short } = pickByDifficulty(avail, mix, similar, chosen);
    if (!picked.length) return setMsg({ ok: false, text: "Süzgece uyan soru yok ya da soru sayısı yazılmadı." });
    add(picked);
    setMix({ 1: 0, 2: 0, 3: 0 });
    setMsg(short.length ? { ok: false, text: `${picked.length} soru “${sec.name}” bölümüne eklendi; yetmeyen: ${short.join(", ")}.` } : { ok: true, text: `${picked.length} soru “${sec.name}” bölümüne eklendi.` });
  }

  /** Konulara göre seçim (bkz. pickByTopic). */
  function topicFill() {
    const { picked, short } = pickByTopic(topicRows, perTopic, availTopic, similar, chosen);
    if (!picked.length) return setMsg({ ok: false, text: short.join(". ") || "Konulara soru sayısı yazılmadı ya da uyan soru yok." });
    add(picked);
    setPerTopic({});
    setMsg(short.length ? { ok: false, text: `${picked.length} soru “${sec.name}” bölümüne eklendi; yetmeyen: ${short.join(", ")}.` } : { ok: true, text: `${picked.length} soru “${sec.name}” bölümüne eklendi.` });
  }

  /** Bu ekranda cevabı girilen sorular: yanlış seçim düzeltilebilsin diye seçim düğmeleri açık kalır. */
  const [answeredHere, setAnsweredHere] = useState<Set<string>>(() => new Set());
  /** Cevabı olmayan soruya cevap: soru havuzundaki soruya kaydedilir. */
  async function setAnswer(id: string, answer: string) {
    const r = await send("/api/org/question-bank/questions", "PATCH", { ids: [id], set: { answer } });
    if (!r.ok) return setMsg({ ok: false, text: r.error });
    setItems((l) => l.map((q) => (q.id === id ? { ...q, answer } : q)));
    setAnsweredHere((x) => new Set(x).add(id));
    setMsg({ ok: true, text: `Cevap (${answer}) soru havuzundaki soruya da kaydedildi.` });
  }

  /** Sorunun sorunu (yoksa ""). Çalışma kağıdında cevap zorunlu değil; anahtar isteğe bağlı yazdırılır. */
  const issueOf = (q: Item | undefined) => {
    if (!q) return "";
    if (worksheet) return "";
    if (!isOptical(q.type)) return `${QUESTION_TYPES[q.type as QuestionType]?.label ?? q.type} optikle okunamaz`;
    const optionCount = q.content?.options?.length ?? 0;
    if (optionCount > allowed.length) return `${optionCount} şık var, bu türde ${allowed.length}`;
    const k = opticalLetter(q.type, q.answer);
    if (!k) return "cevap yok";
    if (!allowed.includes(k)) return `${k} şıkkı ${EXAM_TYPES[meta.type].label} türünde yok`;
    return "";
  };
  const problems = secs.flatMap((s, si) =>
    s.items.flatMap((id, i) => {
      const p = issueOf(byId.get(id));
      return p ? [`${s.name} ${secOffsets[si] + i + 1}: ${p}`] : [];
    }),
  );
  const total = chosen.size;

  // Ad boş bırakılırsa kullanılacak öneri: "9-A · İlmihal sınavı · 26.11.2026"
  const chosenSubjects = [...new Set([...chosen].map((id) => byId.get(id)?.subject).filter(Boolean))];
  const who = course ? course.label : chosenSubjects.length === 1 ? chosenSubjects[0] : "Kurum";
  const dateLabel = meta.date.split("-").reverse().join(".");
  const suggestedName = studentSetup ? `Özel deneme · ${dateLabel}` : `${who} ${worksheet ? "çalışma kağıdı" : course || chosenSubjects.length === 1 ? "sınavı" : "denemesi"} · ${dateLabel}`;

  // Etkin bölümün özeti: zorluk dağılımı ve konular (müfredat sırasıyla)
  const rankOf = (q: Item | undefined) => (q ? (topicRank[`${q.subject}\t${q.topic}`] ?? Infinity) : Infinity);
  const secQs = sec.items.map((id) => byId.get(id)).filter((q) => !!q);
  const byDiff = [1, 2, 3].map((d) => secQs.filter((q) => q.difficulty === d).length);
  const secTopics = [...secQs.reduce((m, q) => m.set(q.topic || "Konusuz", { n: (m.get(q.topic || "Konusuz")?.n ?? 0) + 1, rank: rankOf(q), subject: q.subject }), new Map<string, { n: number; rank: number; subject: string }>())]
    .sort(([ta, a], [tb, b]) => a.subject.localeCompare(b.subject, "tr") || a.rank - b.rank || ta.localeCompare(tb, "tr"));
  const [topicsOpen, setTopicsOpen] = useState(false);

  /** Etkin bölümün sorularını sıralar: müfredat sırası (aynı konuda kolaydan zora), kolaydan zora ya da karışık. */
  function sortSection(how: string) {
    const d = (id: string) => byId.get(id)?.difficulty ?? 2;
    dispatch({
      type: "reorder",
      reorder: (items) => {
        const l = [...items];
        if (how === "curriculum") {
          // Bölümdeki bütün sorular yüklüyse sıralanır; bilinmeyen soru varsa sıra korunur
          const known = l.flatMap((id) => {
            const q = byId.get(id);
            return q ? [{ id, q }] : [];
          });
          if (known.length < l.length) return l;
          return known
            .sort((a, b) => a.q.subject.localeCompare(b.q.subject, "tr") || rankOf(a.q) - rankOf(b.q) || (a.q.topic || "").localeCompare(b.q.topic || "", "tr") || d(a.id) - d(b.id))
            .map((x) => x.id);
        } else if (how === "difficulty") l.sort((a, b) => d(a) - d(b));
        else if (how === "shuffle") return shuffle(l);
        return l;
      },
    });
  }

  async function create() {
    const name = meta.name.trim() || suggestedName;
    if (!total) return setMsg({ ok: false, text: "Bölümlere soru ekleyin." });
    if (problems.length) return setMsg({ ok: false, text: `Önce şunları düzeltin: ${problems.slice(0, 3).join("; ")}${problems.length > 3 ? "…" : ""}` });
    if (pairs.same && !confirm(`Bu ${worksheet ? "çalışma kağıdında" : "denemede"} ${pairs.same} çift aynı soru var (işaretli sorular). Yine de ${edit ? "kaydedilsin" : "oluşturulsun"} mi?`)) return;
    setBusy(true);
    setMsg(null);
    const r = await send<{ id: string }>(edit ? `/api/org/exams/${edit.id}/questions` : "/api/org/exams/from-bank", edit ? "PUT" : "POST", {
      ...meta,
      name,
      courseId: meta.courseId || null,
      ...(studentSetup ? { targetStudentId: studentSetup.id } : {}),
      sections: secs.map((s) => ({ name: s.name, items: s.items })),
    });
    if (!r.ok) {
      setBusy(false);
      return setMsg({ ok: false, text: r.error });
    }
    setDone(true);
    if (edit) {
      setMsg({ ok: true, text: "Kaydedildi; deneme açılıyor…" });
      return router.push(`/kurum/denemeler/${edit.id}`);
    }
    setCreated(r.data.id);
    setMsg({ ok: true, text: worksheet ? "Çalışma kağıdı oluşturuldu; kitapçık açılıyor…" : "Sınav oluşturuldu; kitapçık açılıyor…" });
    router.push(`/kurum/denemeler/${r.data.id}/kitapcik`);
  }

  return {
    // Girdi
    courses,
    grades,
    studentSetup,
    examTypes,
    isEdit: !!edit,
    // Deneme bilgileri
    meta,
    setMeta,
    worksheet,
    course,
    room,
    suggestedName,
    changeType,
    changeCourse,
    // Bölümler
    secs,
    active,
    sec,
    secOffset,
    total,
    selectSection,
    addStudentCourseSections,
    addSection,
    renameSection,
    clearSection,
    deleteSection,
    // Havuz ve süzgeç
    byId,
    subjects,
    f,
    filter,
    pool,
    addedInPool,
    shown,
    setShown,
    gradeChoices,
    topicChoices,
    topicGroups,
    seenByRoom,
    hiddenOpen,
    where,
    nearChosen,
    add,
    remove,
    move,
    // Otomatik seçim
    autoMode,
    setAutoMode,
    mix,
    setMix,
    availBy,
    availSubjects,
    perTopic,
    setPerTopic,
    everyTopic,
    setEveryTopic,
    topicRows,
    want,
    scope,
    randomFill,
    topicFill,
    // Seçilen sorular
    allowed,
    answeredHere,
    setAnswer,
    issueOf,
    secQs,
    byDiff,
    secTopics,
    topicsOpen,
    setTopicsOpen,
    sortSection,
    // Kaydetme
    problems,
    pairs,
    busy,
    created,
    msg,
    create,
    preview,
    setPreview,
    reading,
    setReading,
  };
}

export type BankExamBuilderState = ReturnType<typeof useBankExamBuilder>;
