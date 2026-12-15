ALTER TABLE "Institution" ADD COLUMN "periodExamPreparation" BOOLEAN NOT NULL DEFAULT false;

UPDATE "Institution"
SET "periodExamPreparation" = true
WHERE EXISTS (
  SELECT 1 FROM "AcademicYear" y
  JOIN "StudentPeriodCourse" c ON c."academicYearId" = y."id"
  WHERE y."ownerId" = "Institution"."id"
) OR EXISTS (
  SELECT 1 FROM "Exam" e
  JOIN "ExamPersonalization" p ON p."examId" = e."id"
  WHERE e."ownerId" = "Institution"."id"
);

ALTER TABLE "ExamPersonalization" ADD COLUMN "archivedAt" DATETIME;

CREATE TABLE "PeriodExamDraft" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "ownerId" TEXT NOT NULL,
    "data" TEXT NOT NULL,
    "revision" INTEGER NOT NULL DEFAULT 1,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "PeriodExamDraft_ownerId_fkey" FOREIGN KEY ("ownerId") REFERENCES "Institution" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE INDEX "PeriodExamDraft_ownerId_updatedAt_idx" ON "PeriodExamDraft"("ownerId", "updatedAt");
