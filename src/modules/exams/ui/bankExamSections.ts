import { templateOf, type Sec } from "./bankExam";

/** Deneme bölümleri ve etkin bölüm: bölüm / soru ekleme, çıkarma, sıralama geçişleri (saf). */
export type SectionsState = { secs: Sec[]; active: number };

export type SectionsAction =
  | { type: "select"; index: number }
  /** Etkin bölüme ekler; bölümde zaten olanlar atlanır */
  | { type: "add"; ids: string[] }
  /** Adlandırılmış ders bölümlerini açar veya soruları bu bölümlere ekler. */
  | { type: "addCourseSections"; additions: { name: string; ids: string[] }[] }
  /** Soruyu hangi bölümdeyse oradan çıkarır. */
  | { type: "remove"; id: string }
  | { type: "move"; index: number; delta: number }
  | { type: "rename"; name: string }
  | { type: "clear" }
  /** Etkin bölümün soru sırasını verilen fonksiyonla yeniden kurar */
  | { type: "reorder"; reorder: (items: string[]) => string[] }
  /** Yeni bölüm: havuzda seçili ders varsa ve o adla bölüm yoksa dersin adı, yoksa "Bölüm N". */
  | { type: "addSection"; subject: string }
  | { type: "deleteSection" }
  /** Sınav türü değişince bölümler şablondan yeniden kurulur, seçilen sorular sıfırlanır */
  | { type: "changeType"; examType: string };

export function initSections({ edit, preset }: { edit?: { type: string; sections: { name: string; items: string[] }[] }; preset?: { items: string[]; sections?: { name: string; items: string[] }[] } }): SectionsState {
  if (!edit && preset?.sections?.length) {
    return {
      secs: preset.sections.map((x) => ({ name: x.name, target: 0, items: x.items })),
      active: 0,
    };
  }
  return {
    secs: edit
      ? edit.sections.map((x, i) => ({ name: x.name, target: edit.type === "SERBEST" ? 0 : (templateOf(edit.type)[i]?.target ?? 0), items: x.items }))
      : templateOf("SERBEST").map((x, i) => (i === 0 && preset?.items.length ? { ...x, items: preset.items } : x)),
    active: 0,
  };
}

const updateActive = (st: SectionsState, fn: (s: Sec) => Sec): SectionsState => ({ ...st, secs: st.secs.map((s, i) => (i === st.active ? fn(s) : s)) });

export function sectionsReducer(st: SectionsState, a: SectionsAction): SectionsState {
  switch (a.type) {
    case "select":
      return { ...st, active: a.index };
    case "add":
      return updateActive(st, (s) => ({ ...s, items: [...s.items, ...a.ids.filter((id) => !s.items.includes(id))] }));
    case "addCourseSections": {
      const secs = st.secs.filter((s) => st.secs.length !== 1 || s.name !== "Genel" || s.items.length);
      const chosen = new Set(secs.flatMap((s) => s.items));
      for (const entry of a.additions) {
        const ids = entry.ids.filter((id) => !chosen.has(id));
        ids.forEach((id) => chosen.add(id));
        const index = secs.findIndex((s) => s.name === entry.name);
        if (index < 0) secs.push({ name: entry.name, target: 0, items: ids });
        else secs[index] = { ...secs[index], items: [...secs[index].items, ...ids] };
      }
      return { secs, active: Math.max(0, secs.findIndex((s) => s.name === a.additions[0]?.name)) };
    }
    case "remove":
      return { ...st, secs: st.secs.map((s) => ({ ...s, items: s.items.filter((x) => x !== a.id) })) };
    case "move":
      return updateActive(st, (s) => {
        const l = [...s.items];
        const j = a.index + a.delta;
        if (j < 0 || j >= l.length) return s;
        [l[a.index], l[j]] = [l[j], l[a.index]];
        return { ...s, items: l };
      });
    case "rename":
      return updateActive(st, (s) => ({ ...s, name: a.name }));
    case "clear":
      return updateActive(st, (s) => ({ ...s, items: [] }));
    case "reorder":
      return updateActive(st, (s) => ({ ...s, items: a.reorder(s.items) }));
    case "addSection": {
      const name = a.subject && !st.secs.some((s) => s.name === a.subject) ? a.subject : `Bölüm ${st.secs.length + 1}`;
      return { secs: [...st.secs, { name, target: 0, items: [] }], active: st.secs.length };
    }
    case "deleteSection":
      return { secs: st.secs.filter((_, i) => i !== st.active), active: 0 };
    case "changeType":
      return { secs: templateOf(a.examType), active: 0 };
  }
}
