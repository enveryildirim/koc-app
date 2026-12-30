-- AlterTable
ALTER TABLE "TermReportNote" ADD COLUMN "ratings" TEXT NOT NULL DEFAULT '{}';
ALTER TABLE "TermReportNote" ADD COLUMN "extras" TEXT NOT NULL DEFAULT '{}';

-- CreateTable
CREATE TABLE "TermReportComment" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "ownerId" TEXT NOT NULL,
    "termId" TEXT NOT NULL,
    "studentId" TEXT NOT NULL,
    "sourceKey" TEXT NOT NULL,
    "label" TEXT NOT NULL,
    "authorName" TEXT NOT NULL DEFAULT '',
    "teacherId" TEXT,
    "courseId" TEXT,
    "body" TEXT NOT NULL DEFAULT '',
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "TermReportComment_termId_fkey" FOREIGN KEY ("termId") REFERENCES "AcademicTerm" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "TermReportComment_studentId_fkey" FOREIGN KEY ("studentId") REFERENCES "Student" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateIndex
CREATE UNIQUE INDEX "TermReportComment_termId_studentId_sourceKey_key" ON "TermReportComment"("termId", "studentId", "sourceKey");

-- CreateIndex
CREATE INDEX "TermReportComment_ownerId_termId_idx" ON "TermReportComment"("ownerId", "termId");

-- CreateIndex
CREATE INDEX "TermReportComment_studentId_idx" ON "TermReportComment"("studentId");

-- CreateIndex
CREATE INDEX "TermReportComment_teacherId_idx" ON "TermReportComment"("teacherId");
