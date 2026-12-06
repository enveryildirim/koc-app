-- CreateTable
CREATE TABLE "Subject" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "ownerId" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "key" TEXT NOT NULL,
    "kind" TEXT NOT NULL DEFAULT 'SCHOOL',
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- CreateTable
CREATE TABLE "Level" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "ownerId" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "key" TEXT NOT NULL,
    "order" INTEGER NOT NULL DEFAULT 0,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- RedefineTables
PRAGMA defer_foreign_keys=ON;
PRAGMA foreign_keys=OFF;
CREATE TABLE "new_Classroom" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "ownerId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "level" TEXT NOT NULL DEFAULT '',
    "levelId" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "mentorId" TEXT,
    CONSTRAINT "Classroom_levelId_fkey" FOREIGN KEY ("levelId") REFERENCES "Level" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "Classroom_mentorId_fkey" FOREIGN KEY ("mentorId") REFERENCES "Teacher" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);
INSERT INTO "new_Classroom" ("createdAt", "id", "level", "mentorId", "name", "ownerId") SELECT "createdAt", "id", "level", "mentorId", "name", "ownerId" FROM "Classroom";
DROP TABLE "Classroom";
ALTER TABLE "new_Classroom" RENAME TO "Classroom";
CREATE UNIQUE INDEX "Classroom_ownerId_name_key" ON "Classroom"("ownerId", "name");
CREATE TABLE "new_Homework" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "ownerId" TEXT NOT NULL,
    "classroomId" TEXT NOT NULL,
    "subject" TEXT NOT NULL,
    "subjectId" TEXT,
    "title" TEXT NOT NULL,
    "description" TEXT NOT NULL DEFAULT '',
    "assignedAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "dueDate" DATETIME NOT NULL,
    CONSTRAINT "Homework_classroomId_fkey" FOREIGN KEY ("classroomId") REFERENCES "Classroom" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "Homework_subjectId_fkey" FOREIGN KEY ("subjectId") REFERENCES "Subject" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);
INSERT INTO "new_Homework" ("assignedAt", "classroomId", "description", "dueDate", "id", "ownerId", "subject", "title") SELECT "assignedAt", "classroomId", "description", "dueDate", "id", "ownerId", "subject", "title" FROM "Homework";
DROP TABLE "Homework";
ALTER TABLE "new_Homework" RENAME TO "Homework";
CREATE TABLE "new_Course" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "ownerId" TEXT NOT NULL,
    "classroomId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "subjectId" TEXT,
    "kind" TEXT NOT NULL DEFAULT 'SCHOOL',
    "teacherId" TEXT,
    "external" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "Course_classroomId_fkey" FOREIGN KEY ("classroomId") REFERENCES "Classroom" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "Course_subjectId_fkey" FOREIGN KEY ("subjectId") REFERENCES "Subject" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "Course_teacherId_fkey" FOREIGN KEY ("teacherId") REFERENCES "Teacher" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);
INSERT INTO "new_Course" ("classroomId", "createdAt", "external", "id", "kind", "name", "ownerId", "teacherId") SELECT "classroomId", "createdAt", "external", "id", "kind", "name", "ownerId", "teacherId" FROM "Course";
DROP TABLE "Course";
ALTER TABLE "new_Course" RENAME TO "Course";
CREATE INDEX "Course_ownerId_idx" ON "Course"("ownerId");
CREATE UNIQUE INDEX "Course_classroomId_name_key" ON "Course"("classroomId", "name");
CREATE UNIQUE INDEX "Course_classroomId_subjectId_key" ON "Course"("classroomId", "subjectId");
CREATE TABLE "new_LessonPlan" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "ownerId" TEXT NOT NULL,
    "classroomId" TEXT NOT NULL,
    "subject" TEXT NOT NULL,
    "subjectId" TEXT,
    "year" INTEGER NOT NULL,
    "startDate" TEXT NOT NULL,
    "source" TEXT NOT NULL,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "LessonPlan_classroomId_fkey" FOREIGN KEY ("classroomId") REFERENCES "Classroom" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "LessonPlan_subjectId_fkey" FOREIGN KEY ("subjectId") REFERENCES "Subject" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);
INSERT INTO "new_LessonPlan" ("classroomId", "createdAt", "id", "ownerId", "source", "startDate", "subject", "updatedAt", "year") SELECT "classroomId", "createdAt", "id", "ownerId", "source", "startDate", "subject", "updatedAt", "year" FROM "LessonPlan";
DROP TABLE "LessonPlan";
ALTER TABLE "new_LessonPlan" RENAME TO "LessonPlan";
CREATE UNIQUE INDEX "LessonPlan_ownerId_classroomId_subject_year_key" ON "LessonPlan"("ownerId", "classroomId", "subject", "year");
CREATE TABLE "new_QuestionItem" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "ownerId" TEXT NOT NULL,
    "personalQuestionId" TEXT,
    "withdrawnByAuthorAt" DATETIME,
    "sourceId" TEXT,
    "page" INTEGER,
    "crop" TEXT NOT NULL DEFAULT '',
    "curriculumTopicId" TEXT,
    "archivedAt" DATETIME,
    "imageKey" TEXT NOT NULL DEFAULT '',
    "type" TEXT NOT NULL DEFAULT 'MC',
    "content" TEXT NOT NULL DEFAULT '',
    "subject" TEXT NOT NULL,
    "subjectId" TEXT,
    "topic" TEXT NOT NULL DEFAULT '',
    "grade" TEXT NOT NULL DEFAULT '',
    "levelId" TEXT,
    "difficulty" INTEGER NOT NULL DEFAULT 2,
    "level" TEXT NOT NULL DEFAULT '',
    "answer" TEXT NOT NULL DEFAULT '',
    "text" TEXT NOT NULL DEFAULT '',
    "explanation" TEXT NOT NULL DEFAULT '',
    "sourceNote" TEXT NOT NULL DEFAULT '',
    "searchText" TEXT NOT NULL DEFAULT '',
    "origin" TEXT NOT NULL DEFAULT 'MANUAL',
    "needsReview" BOOLEAN NOT NULL DEFAULT false,
    "agentNote" TEXT NOT NULL DEFAULT '',
    "basis" TEXT NOT NULL DEFAULT '',
    "answerBy" TEXT NOT NULL DEFAULT '',
    "transcript" TEXT NOT NULL DEFAULT '',
    "transcriptBy" TEXT NOT NULL DEFAULT '',
    "imageHash" TEXT NOT NULL DEFAULT '',
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "QuestionItem_personalQuestionId_fkey" FOREIGN KEY ("personalQuestionId") REFERENCES "PersonalQuestion" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "QuestionItem_sourceId_fkey" FOREIGN KEY ("sourceId") REFERENCES "QuestionSource" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "QuestionItem_subjectId_fkey" FOREIGN KEY ("subjectId") REFERENCES "Subject" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "QuestionItem_levelId_fkey" FOREIGN KEY ("levelId") REFERENCES "Level" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);
INSERT INTO "new_QuestionItem" ("agentNote", "answer", "answerBy", "archivedAt", "basis", "content", "createdAt", "crop", "curriculumTopicId", "difficulty", "explanation", "grade", "id", "imageHash", "imageKey", "level", "needsReview", "origin", "ownerId", "page", "personalQuestionId", "searchText", "sourceId", "sourceNote", "subject", "text", "topic", "transcript", "transcriptBy", "type", "withdrawnByAuthorAt") SELECT "agentNote", "answer", "answerBy", "archivedAt", "basis", "content", "createdAt", "crop", "curriculumTopicId", "difficulty", "explanation", "grade", "id", "imageHash", "imageKey", "level", "needsReview", "origin", "ownerId", "page", "personalQuestionId", "searchText", "sourceId", "sourceNote", "subject", "text", "topic", "transcript", "transcriptBy", "type", "withdrawnByAuthorAt" FROM "QuestionItem";
DROP TABLE "QuestionItem";
ALTER TABLE "new_QuestionItem" RENAME TO "QuestionItem";
CREATE UNIQUE INDEX "QuestionItem_personalQuestionId_key" ON "QuestionItem"("personalQuestionId");
CREATE INDEX "QuestionItem_ownerId_subject_idx" ON "QuestionItem"("ownerId", "subject");
CREATE INDEX "QuestionItem_subjectId_idx" ON "QuestionItem"("subjectId");
CREATE TABLE "new_CurriculumTopic" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "ownerId" TEXT NOT NULL,
    "subject" TEXT NOT NULL,
    "subjectId" TEXT,
    "grade" TEXT NOT NULL,
    "levelId" TEXT,
    "unit" TEXT NOT NULL DEFAULT '',
    "topic" TEXT NOT NULL,
    "code" TEXT NOT NULL DEFAULT '',
    "outcome" TEXT NOT NULL DEFAULT '',
    "weeks" INTEGER NOT NULL DEFAULT 1,
    "order" INTEGER NOT NULL,
    CONSTRAINT "CurriculumTopic_subjectId_fkey" FOREIGN KEY ("subjectId") REFERENCES "Subject" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "CurriculumTopic_levelId_fkey" FOREIGN KEY ("levelId") REFERENCES "Level" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);
INSERT INTO "new_CurriculumTopic" ("code", "grade", "id", "order", "outcome", "ownerId", "subject", "topic", "unit", "weeks") SELECT "code", "grade", "id", "order", "outcome", "ownerId", "subject", "topic", "unit", "weeks" FROM "CurriculumTopic";
DROP TABLE "CurriculumTopic";
ALTER TABLE "new_CurriculumTopic" RENAME TO "CurriculumTopic";
CREATE INDEX "CurriculumTopic_ownerId_subject_grade_idx" ON "CurriculumTopic"("ownerId", "subject", "grade");
PRAGMA foreign_keys=ON;
PRAGMA defer_foreign_keys=OFF;

-- CreateIndex
CREATE UNIQUE INDEX "Subject_ownerId_code_key" ON "Subject"("ownerId", "code");

-- CreateIndex
CREATE UNIQUE INDEX "Subject_ownerId_key_key" ON "Subject"("ownerId", "key");

-- CreateIndex
CREATE UNIQUE INDEX "Level_ownerId_code_key" ON "Level"("ownerId", "code");

-- CreateIndex
CREATE UNIQUE INDEX "Level_ownerId_key_key" ON "Level"("ownerId", "key");

