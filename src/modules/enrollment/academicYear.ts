import { addDays, ymd } from "@/shared/date";

/** Eylül–Ağustos, kurumun eğitim yılı tanımlanana kadar kullanılan takvim. */
export function defaultAcademicYear(date = ymd()) {
  const [year, month] = date.split("-").map(Number);
  return month >= 9 ? year : year - 1;
}

export const academicYearLabel = (year: number) => `${year}–${year + 1}`;
export const defaultAcademicDates = (year: number) => ({ startsOn: `${year}-09-01`, endsOn: `${year + 1}-08-31` });

/** Sınıf adı sayıyla başlıyorsa bir üst düzeyi önerir. */
export function promotedClassName(name: string, grade: string) {
  if (grade === "12") return null;
  const match = /^(1[0-2]|[6-9])(?!\d)/.exec(name);
  if (!match) return /^[6-9]$|^1[01]$/.test(grade) ? null : name;
  if (grade && match[1] !== grade) return null;
  const level = Number(match[1]);
  return level === 12 ? null : `${level + 1}${name.slice(match[0].length)}`;
}

/** Önerilen dönem adlarıyla eğitim yılını eşit parçalara böler (tarihleri birim düzeltir). */
export function suggestTerms(names: string[], startsOn: string, endsOn: string) {
  const days = Math.round((Date.parse(endsOn) - Date.parse(startsOn)) / 86400000) + 1;
  return names.map((name, i) => ({
    name,
    startsOn: addDays(startsOn, Math.floor((days * i) / names.length)),
    endsOn: addDays(startsOn, Math.floor((days * (i + 1)) / names.length) - 1),
  }));
}
