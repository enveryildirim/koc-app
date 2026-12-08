ALTER TABLE "Exam" ADD COLUMN "targetStudentId" TEXT REFERENCES "Student"("id") ON DELETE CASCADE ON UPDATE CASCADE;

CREATE INDEX "Exam_targetStudentId_idx" ON "Exam"("targetStudentId");
