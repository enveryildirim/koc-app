-- CreateTable
CREATE TABLE "TermReportNote" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "ownerId" TEXT NOT NULL,
    "termId" TEXT NOT NULL,
    "studentId" TEXT NOT NULL,
    "conduct" TEXT NOT NULL DEFAULT '',
    "comment" TEXT NOT NULL DEFAULT '',
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "TermReportNote_termId_fkey" FOREIGN KEY ("termId") REFERENCES "AcademicTerm" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "TermReportNote_studentId_fkey" FOREIGN KEY ("studentId") REFERENCES "Student" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "LevelDecision" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "ownerId" TEXT NOT NULL,
    "academicYearId" TEXT NOT NULL,
    "studentId" TEXT NOT NULL,
    "decision" TEXT NOT NULL,
    "suggested" TEXT NOT NULL DEFAULT '',
    "note" TEXT NOT NULL DEFAULT '',
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "LevelDecision_academicYearId_fkey" FOREIGN KEY ("academicYearId") REFERENCES "AcademicYear" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "LevelDecision_studentId_fkey" FOREIGN KEY ("studentId") REFERENCES "Student" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateIndex
CREATE INDEX "TermReportNote_ownerId_idx" ON "TermReportNote"("ownerId");

-- CreateIndex
CREATE UNIQUE INDEX "TermReportNote_termId_studentId_key" ON "TermReportNote"("termId", "studentId");

-- CreateIndex
CREATE INDEX "LevelDecision_ownerId_idx" ON "LevelDecision"("ownerId");

-- CreateIndex
CREATE UNIQUE INDEX "LevelDecision_academicYearId_studentId_key" ON "LevelDecision"("academicYearId", "studentId");

