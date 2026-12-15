-- CreateTable
CREATE TABLE "SchoolGrade" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "termId" TEXT NOT NULL,
    "studentId" TEXT NOT NULL,
    "subjectId" TEXT NOT NULL,
    "exam1" REAL,
    "exam2" REAL,
    "perf1" REAL,
    "perf2" REAL,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "SchoolGrade_termId_fkey" FOREIGN KEY ("termId") REFERENCES "AcademicTerm" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "SchoolGrade_studentId_fkey" FOREIGN KEY ("studentId") REFERENCES "Student" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "SchoolGrade_subjectId_fkey" FOREIGN KEY ("subjectId") REFERENCES "Subject" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "SchoolAbsence" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "termId" TEXT NOT NULL,
    "studentId" TEXT NOT NULL,
    "excused" REAL NOT NULL DEFAULT 0,
    "unexcused" REAL NOT NULL DEFAULT 0,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "SchoolAbsence_termId_fkey" FOREIGN KEY ("termId") REFERENCES "AcademicTerm" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "SchoolAbsence_studentId_fkey" FOREIGN KEY ("studentId") REFERENCES "Student" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateIndex
CREATE INDEX "SchoolGrade_studentId_idx" ON "SchoolGrade"("studentId");

-- CreateIndex
CREATE UNIQUE INDEX "SchoolGrade_termId_studentId_subjectId_key" ON "SchoolGrade"("termId", "studentId", "subjectId");

-- CreateIndex
CREATE UNIQUE INDEX "SchoolAbsence_termId_studentId_key" ON "SchoolAbsence"("termId", "studentId");

