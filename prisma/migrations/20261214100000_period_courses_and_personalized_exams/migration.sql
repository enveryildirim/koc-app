-- CreateTable
CREATE TABLE "StudentPeriodCourse" (
    "academicYearId" TEXT NOT NULL,
    "term" INTEGER NOT NULL,
    "studentId" TEXT NOT NULL,
    "subjectId" TEXT NOT NULL,
    "sourceCode" TEXT NOT NULL,
    "sourceName" TEXT NOT NULL,
    "coursePeriod" INTEGER,
    "category" TEXT NOT NULL,
    "credit" INTEGER,
    "session" TEXT NOT NULL,

    PRIMARY KEY ("academicYearId", "term", "studentId", "subjectId"),
    CONSTRAINT "StudentPeriodCourse_academicYearId_fkey" FOREIGN KEY ("academicYearId") REFERENCES "AcademicYear" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "StudentPeriodCourse_studentId_fkey" FOREIGN KEY ("studentId") REFERENCES "Student" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "StudentPeriodCourse_subjectId_fkey" FOREIGN KEY ("subjectId") REFERENCES "Subject" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "ExamPersonalization" (
    "examId" TEXT NOT NULL PRIMARY KEY,
    "academicYear" INTEGER NOT NULL,
    "term" INTEGER NOT NULL,
    "formVersion" INTEGER NOT NULL,
    "subjects" TEXT NOT NULL,
    "questions" TEXT NOT NULL,
    "requestKey" TEXT NOT NULL,
    CONSTRAINT "ExamPersonalization_examId_fkey" FOREIGN KEY ("examId") REFERENCES "Exam" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "ExamParticipant" (
    "examId" TEXT NOT NULL,
    "studentId" TEXT NOT NULL,
    "studentNo" TEXT NOT NULL,
    "studentName" TEXT NOT NULL,
    "subjectIds" TEXT NOT NULL,
    "answers" TEXT,
    "gradedAt" DATETIME,

    PRIMARY KEY ("examId", "studentId"),
    CONSTRAINT "ExamParticipant_examId_fkey" FOREIGN KEY ("examId") REFERENCES "ExamPersonalization" ("examId") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "ExamParticipant_studentId_fkey" FOREIGN KEY ("studentId") REFERENCES "Student" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "ExamQuestionImage" (
    "examId" TEXT NOT NULL,
    "itemId" TEXT NOT NULL,
    "mime" TEXT NOT NULL,
    "data" BLOB NOT NULL,

    PRIMARY KEY ("examId", "itemId"),
    CONSTRAINT "ExamQuestionImage_examId_fkey" FOREIGN KEY ("examId") REFERENCES "ExamPersonalization" ("examId") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateIndex
CREATE INDEX "StudentPeriodCourse_studentId_idx" ON "StudentPeriodCourse"("studentId");

-- CreateIndex
CREATE INDEX "StudentPeriodCourse_subjectId_idx" ON "StudentPeriodCourse"("subjectId");

-- CreateIndex
CREATE UNIQUE INDEX "ExamPersonalization_requestKey_key" ON "ExamPersonalization"("requestKey");

-- CreateIndex
CREATE INDEX "ExamParticipant_studentId_idx" ON "ExamParticipant"("studentId");
