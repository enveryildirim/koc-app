-- Geçmişi olan öğretmen, sınıf ve ders silinmez, arşivlenir (cascade ile yoklama/not geçmişi gitmesin)
ALTER TABLE "Teacher" ADD COLUMN "archivedAt" DATETIME;
ALTER TABLE "Classroom" ADD COLUMN "archivedAt" DATETIME;
ALTER TABLE "Course" ADD COLUMN "archivedAt" DATETIME;
