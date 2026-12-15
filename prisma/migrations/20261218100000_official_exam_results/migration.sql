-- CreateTable
CREATE TABLE "OfficialExamResult" (
    "academicYearId" TEXT NOT NULL,
    "term" INTEGER NOT NULL,
    "studentId" TEXT NOT NULL,
    "subjectId" TEXT NOT NULL,
    "score" INTEGER,
    "updatedAt" DATETIME NOT NULL,

    PRIMARY KEY ("academicYearId", "term", "studentId", "subjectId"),
    CONSTRAINT "OfficialExamResult_academicYearId_fkey" FOREIGN KEY ("academicYearId") REFERENCES "AcademicYear" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "OfficialExamResult_studentId_fkey" FOREIGN KEY ("studentId") REFERENCES "Student" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "OfficialExamResult_subjectId_fkey" FOREIGN KEY ("subjectId") REFERENCES "Subject" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateIndex
CREATE INDEX "OfficialExamResult_studentId_idx" ON "OfficialExamResult"("studentId");

-- CreateIndex
CREATE INDEX "OfficialExamResult_subjectId_idx" ON "OfficialExamResult"("subjectId");
