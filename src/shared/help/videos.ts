/**
 * "Nasıl yapılır" videoları (public/videolar/). video/ projesinde üretilir:
 * npm run capture:howto && npm run render:howto. Kimlik video/src/howto/specs.ts ile aynı; süre videonun süresi (saniye, yuvarlanmış).
 */
import type { HelpVideo } from "./types";

const video = (id: string, title: string, seconds: number): HelpVideo => ({ id, title, seconds });

export const HELP_VIDEOS = {
  attendance: video("yoklama-almak", "Yoklama almak", 20),
  homework: video("odev-vermek", "Ödev vermek ve işaretlemek", 29),
  grades: video("puan-girmek", "Sözlü ve yazılı notu girmek", 25),
  classesStudents: video("sinif-ogrenci-eklemek", "Sınıf ve öğrenci eklemek", 35),
  timetable: video("ders-programi", "Ders programını girmek", 26),
  teachers: video("ogretmen-eklemek", "Öğretmen eklemek", 23),
  examResults: video("deneme-sonucu-yuklemek", "Deneme sonuçlarını yüklemek", 35),
  parentReport: video("veli-raporu-gondermek", "Haftalık veli raporunu göndermek", 30),
  pdfQuestions: video("pdf-den-soru", "PDF'den soru havuzuna soru eklemek", 31),
  poolExam: video("havuzdan-sinav", "Havuzdan sınav hazırlamak", 25),
  curriculumPlan: video("mufredattan-plan", "Müfredattan yıllık plan oluşturmak", 31),
  // Dahili ders
  memorization: video("ezber-takibi", "Ezber parçası eklemek ve işaretlemek", 27),
  termReport: video("devre-karnesi", "Devre karnesini doldurmak", 26),
  levelPromotion: video("seviye-gecisi", "Seviye geçiş kararını vermek", 25),
  // Açık lise
  periodExam: video("donem-denemesi", "Dönem derslerinden deneme hazırlamak", 35),
  officialResults: video("resmi-sonuclar", "Resmî sınav sonuçlarını aktarmak", 31),
  periodCourses: video("donem-dersleri", "Dönem derslerini Excel'den aktarmak", 29),
  // Okul kayıtları (Ortaokul ve Örgün lise)
  schoolGrades: video("okul-notu-girmek", "Okul notunu girmek", 27),
  schoolGradeImport: video("okul-notlari-aktarmak", "Okul notlarını Excel'den aktarmak", 31),
  schoolAbsence: video("okul-devamsizligi", "Okul devamsızlığını girmek", 25),
} satisfies Record<string, HelpVideo>;

/**
 * Yalnızca bazı birim türlerinde geçerli işlerin videoları: yardım konusuna değil, türün yardım paragrafına bağlıdır
 * (app/kurum/_turler, `help[].video`). Ör. ortaokulda gelmeyenleri veliye bildirmek.
 */
export const TYPE_HELP_VIDEOS = {
  absenceNotice: video("gelmeyenleri-bildirmek", "Gelmeyenleri veliye bildirmek", 32),
  performanceTask: video("performans-gorevi", "Performans görevini izlemek", 29),
} satisfies Record<string, HelpVideo>;
