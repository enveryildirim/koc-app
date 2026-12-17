-- RedefineTables
PRAGMA defer_foreign_keys=ON;
PRAGMA foreign_keys=OFF;
CREATE TABLE "new_Exam" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "ownerId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "type" TEXT NOT NULL,
    "date" DATETIME NOT NULL,
    "sections" TEXT NOT NULL,
    "bookletB" BOOLEAN NOT NULL DEFAULT true,
    "booklets" INTEGER NOT NULL DEFAULT 2,
    "wrongPer" INTEGER NOT NULL DEFAULT 4,
    "scoring" TEXT NOT NULL DEFAULT '',
    "readerFormat" TEXT NOT NULL DEFAULT '',
    "omrStudentNo" BOOLEAN NOT NULL DEFAULT true,
    "printSettings" TEXT NOT NULL DEFAULT '',
    "purpose" TEXT NOT NULL DEFAULT 'EXAM',
    "courseId" TEXT,
    "targetStudentId" TEXT,
    "solutionToken" TEXT,
    "solutionTokenHash" TEXT,
    "solutionTokenSealed" TEXT,
    "solutionsOpen" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "Exam_courseId_fkey" FOREIGN KEY ("courseId") REFERENCES "Course" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "Exam_targetStudentId_fkey" FOREIGN KEY ("targetStudentId") REFERENCES "Student" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);
INSERT INTO "new_Exam" ("bookletB", "booklets", "courseId", "createdAt", "date", "id", "name", "omrStudentNo", "ownerId", "purpose", "readerFormat", "scoring", "sections", "solutionToken", "solutionTokenHash", "solutionTokenSealed", "solutionsOpen", "targetStudentId", "type", "wrongPer") SELECT "bookletB", "booklets", "courseId", "createdAt", "date", "id", "name", "omrStudentNo", "ownerId", "purpose", "readerFormat", "scoring", "sections", "solutionToken", "solutionTokenHash", "solutionTokenSealed", "solutionsOpen", "targetStudentId", "type", "wrongPer" FROM "Exam";
DROP TABLE "Exam";
ALTER TABLE "new_Exam" RENAME TO "Exam";
CREATE UNIQUE INDEX "Exam_solutionToken_key" ON "Exam"("solutionToken");
CREATE UNIQUE INDEX "Exam_solutionTokenHash_key" ON "Exam"("solutionTokenHash");
CREATE INDEX "Exam_ownerId_date_idx" ON "Exam"("ownerId", "date");
CREATE INDEX "Exam_targetStudentId_idx" ON "Exam"("targetStudentId");
PRAGMA foreign_keys=ON;
PRAGMA defer_foreign_keys=OFF;
