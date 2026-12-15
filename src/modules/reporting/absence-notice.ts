/**
 * Veliye aynı gün devamsızlık bildirimi — saf fonksiyonlar (istemci + sunucu güvenli). Kurum türleri planı, 3.2:
 * ortaokulda yoklamada "gelmedi" işaretlenen öğrencinin velisine o gün kısa bir mesaj gider. Geç kalma ve izinli
 * ders mesaja girmez; onlar haftalık raporda kalır.
 */
import { fmtDay } from "@/shared/date";

export type AbsenceNoticeLesson = { startTime: string; subject: string };

/** "Sayın Ayşe Hanım, Ali bugün (15 Aralık Salı) şu derslere gelmedi: 09:00 Matematik, 10:40 Türkçe. …" */
export function absenceNoticeMessage(p: {
  parentName: string;
  studentName: string;
  date: string;
  today: string;
  lessons: AbsenceNoticeLesson[];
  institution: string;
}) {
  const day = fmtDay(p.date, { day: "numeric", month: "long", weekday: "long" });
  const when = p.date === p.today ? `bugün (${day})` : `${day} günü`;
  const lessons = [...p.lessons].sort((a, b) => a.startTime.localeCompare(b.startTime)).map((l) => `${l.startTime} ${l.subject}`);
  const what = lessons.length === 1 ? `${lessons[0]} dersine gelmedi` : `şu derslere gelmedi: ${lessons.join(", ")}`;
  const hello = p.parentName ? `Sayın ${p.parentName},` : "Sayın Velimiz,";
  return [`${hello} ${p.studentName} ${when} ${what}. Bilginize sunarız.`, p.institution].filter(Boolean).join("\n\n");
}
