-- CreateTable
CREATE TABLE "StudentExamSession" (
    "studentId" TEXT NOT NULL,
    "academicYearId" TEXT NOT NULL,
    "term" INTEGER NOT NULL,
    "session" INTEGER NOT NULL,
    "startsAt" TEXT NOT NULL,
    "place" TEXT NOT NULL,
    "district" TEXT NOT NULL,
    "room" TEXT NOT NULL,
    "seat" TEXT NOT NULL,
    "courses" TEXT NOT NULL,
    "updatedAt" DATETIME NOT NULL,

    PRIMARY KEY ("studentId", "academicYearId", "term", "session"),
    CONSTRAINT "StudentExamSession_studentId_fkey" FOREIGN KEY ("studentId") REFERENCES "Student" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "StudentExamSession_academicYearId_fkey" FOREIGN KEY ("academicYearId") REFERENCES "AcademicYear" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateIndex
CREATE INDEX "StudentExamSession_academicYearId_term_idx" ON "StudentExamSession"("academicYearId", "term");

