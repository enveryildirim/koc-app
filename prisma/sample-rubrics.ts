import type { Criterion } from "../src/modules/assessment";

export const RUBRIC_PRESETS: { name: string; kind: string; criteria: Criterion[] }[] = [
  { name: "Kur'an okuma", kind: "RELIGIOUS", criteria: [{ name: "Mahreç", max: 30 }, { name: "Tecvid", max: 30 }, { name: "Akıcılık", max: 20 }, { name: "Adab", max: 20 }] },
  { name: "Ezber", kind: "RELIGIOUS", criteria: [{ name: "Doğruluk", max: 60 }, { name: "Akıcılık", max: 20 }, { name: "Tecvid", max: 20 }] },
  { name: "Bilgi sözlüsü", kind: "", criteria: [{ name: "Bilgi", max: 70 }, { name: "İfade", max: 30 }] },
  { name: "Proje / uygulama", kind: "VOCATIONAL", criteria: [{ name: "Tasarım", max: 30 }, { name: "Uygulama", max: 40 }, { name: "Sunum", max: 30 }] },
  { name: "Yazılı (100 puan)", kind: "", criteria: [{ name: "Puan", max: 100 }] },
];
