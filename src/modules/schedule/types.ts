export type SlotRow = {
  id: string;
  classroomId: string;
  classroomName: string;
  teacherId: string;
  teacherName: string;
  /** Sınıfın dersi (eski satırlarda null olabilir; `syncCourses` bağlar) */
  courseId: string | null;
  subject: string;
  lessonType: string;
  dayOfWeek: number;
  startTime: string;
  endTime: string;
};
export type Opt = { id: string; name: string };
export type TeacherRow = {
  id: string;
  name: string;
  branch: string;
  role: string;
  slotCount: number;
  /** Kişisel giriş linki (yoksa null); lastUsedAt ISO */
  link?: { token: string | null; lastUsedAt: string | null; expired: boolean } | null;
  /** Etüt mesulünün hesabı (e-posta + şifreyle giriş); yoksa null */
  account?: { email: string; status: "active" | "invited"; inviteExpiresAt: string | null } | null;
  /** Etüt mesulünün sorumlu olduğu sınıflar */
  classes?: { id: string; name: string }[];
  /** Sorumlusu olduğu ders sayısı */
  courseCount?: number;
};
export type CourseRow = {
  id: string;
  classroomId: string;
  name: string;
  kind: string;
  teacherId: string | null;
  teacherName: string | null;
  /** Sorumlunun rolü (TEACHER | MENTOR); listelerde etüt mesulü belirtilir (`staffLabel`) */
  teacherRole: string | null;
  external: boolean;
  /** ISO; yeni dersler için "henüz değerlendirme yok" uyarısı yumuşatılır */
  createdAt: string;
  /** Arşivlendiyse ISO tarih */
  archivedAt: string | null;
  /** Programdaki haftalık ders sayısı ve dakikası */
  slotCount: number;
  weeklyMinutes: number;
};

export const TYPE_STYLE: Record<string, string> = {
  GRUP: "border-rule bg-surface text-graphite",
  ETUT: "border-amber-200 bg-amber-50 text-amber-800",
  OZEL: "border-violet-200 bg-violet-50 text-violet-800",
};
