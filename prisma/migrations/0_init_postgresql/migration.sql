-- CreateSchema
CREATE SCHEMA IF NOT EXISTS "public";

-- CreateTable
CREATE TABLE "User" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "passwordHash" TEXT NOT NULL,
    "passwordUnitId" TEXT,
    "passwordLinkHash" TEXT,
    "passwordLinkExpiresAt" TIMESTAMP(3),
    "sessionVersion" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "User_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "InstitutionGroup" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "InstitutionGroup_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Institution" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "groupId" TEXT NOT NULL,
    "type" TEXT NOT NULL,
    "features" TEXT NOT NULL DEFAULT '{}',

    CONSTRAINT "Institution_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SampleInstitution" (
    "institutionId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "refreshedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "SampleInstitution_pkey" PRIMARY KEY ("institutionId")
);

-- CreateTable
CREATE TABLE "AcademicYear" (
    "id" TEXT NOT NULL,
    "ownerId" TEXT NOT NULL,
    "year" INTEGER NOT NULL,
    "startsOn" TEXT NOT NULL,
    "endsOn" TEXT NOT NULL,
    "active" BOOLEAN NOT NULL DEFAULT false,

    CONSTRAINT "AcademicYear_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AcademicTerm" (
    "id" TEXT NOT NULL,
    "academicYearId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "startsOn" TEXT NOT NULL,
    "endsOn" TEXT NOT NULL,

    CONSTRAINT "AcademicTerm_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SchoolGrade" (
    "id" TEXT NOT NULL,
    "termId" TEXT NOT NULL,
    "studentId" TEXT NOT NULL,
    "subjectId" TEXT NOT NULL,
    "exam1" DOUBLE PRECISION,
    "exam2" DOUBLE PRECISION,
    "perf1" DOUBLE PRECISION,
    "perf2" DOUBLE PRECISION,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "SchoolGrade_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SchoolAbsence" (
    "id" TEXT NOT NULL,
    "termId" TEXT NOT NULL,
    "studentId" TEXT NOT NULL,
    "excused" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "unexcused" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "SchoolAbsence_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "TermReportNote" (
    "id" TEXT NOT NULL,
    "ownerId" TEXT NOT NULL,
    "termId" TEXT NOT NULL,
    "studentId" TEXT NOT NULL,
    "conduct" TEXT NOT NULL DEFAULT '',
    "comment" TEXT NOT NULL DEFAULT '',
    "ratings" TEXT NOT NULL DEFAULT '{}',
    "extras" TEXT NOT NULL DEFAULT '{}',
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "TermReportNote_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "TermReportComment" (
    "id" TEXT NOT NULL,
    "ownerId" TEXT NOT NULL,
    "termId" TEXT NOT NULL,
    "studentId" TEXT NOT NULL,
    "sourceKey" TEXT NOT NULL,
    "label" TEXT NOT NULL,
    "authorName" TEXT NOT NULL DEFAULT '',
    "teacherId" TEXT,
    "courseId" TEXT,
    "body" TEXT NOT NULL DEFAULT '',
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "TermReportComment_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "LevelDecision" (
    "id" TEXT NOT NULL,
    "ownerId" TEXT NOT NULL,
    "academicYearId" TEXT NOT NULL,
    "studentId" TEXT NOT NULL,
    "decision" TEXT NOT NULL,
    "suggested" TEXT NOT NULL DEFAULT '',
    "note" TEXT NOT NULL DEFAULT '',
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "LevelDecision_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AcademicYearExclusion" (
    "academicYearId" TEXT NOT NULL,
    "studentId" TEXT NOT NULL,

    CONSTRAINT "AcademicYearExclusion_pkey" PRIMARY KEY ("academicYearId","studentId")
);

-- CreateTable
CREATE TABLE "InstitutionMembership" (
    "userId" TEXT NOT NULL,
    "institutionId" TEXT NOT NULL,
    "role" TEXT NOT NULL DEFAULT 'MEMBER',
    "teacherId" TEXT,
    "managesPassword" BOOLEAN NOT NULL DEFAULT false,
    "lastSeenAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "InstitutionMembership_pkey" PRIMARY KEY ("userId","institutionId")
);

-- CreateTable
CREATE TABLE "PlatformAdmin" (
    "id" INTEGER NOT NULL DEFAULT 1,
    "userId" TEXT NOT NULL,

    CONSTRAINT "PlatformAdmin_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PersonalQuestion" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "subject" TEXT NOT NULL,
    "grade" TEXT NOT NULL DEFAULT '',
    "type" TEXT NOT NULL,
    "content" TEXT NOT NULL,
    "answer" TEXT NOT NULL DEFAULT '',
    "explanation" TEXT NOT NULL DEFAULT '',
    "institutionId" TEXT,
    "requestedScope" TEXT,
    "requestedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "PersonalQuestion_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ApiKey" (
    "id" TEXT NOT NULL,
    "ownerId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "hash" TEXT NOT NULL,
    "prefix" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "lastUsedAt" TIMESTAMP(3),
    "revokedAt" TIMESTAMP(3),

    CONSTRAINT "ApiKey_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "McpOAuthClient" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "redirectUris" TEXT NOT NULL,
    "authMethod" TEXT NOT NULL,
    "secretHash" TEXT,
    "registrationExpiresAt" TIMESTAMP(3),

    CONSTRAINT "McpOAuthClient_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "McpOAuthGrant" (
    "id" TEXT NOT NULL,
    "clientId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "ownerId" TEXT NOT NULL,
    "resource" TEXT NOT NULL,
    "redirectUri" TEXT NOT NULL,
    "challenge" TEXT NOT NULL,
    "codeHash" TEXT,
    "usedCodeHash" TEXT,
    "accessHash" TEXT,
    "accessExpiresAt" TIMESTAMP(3),
    "refreshVersion" INTEGER NOT NULL DEFAULT 0,
    "access" TEXT NOT NULL DEFAULT 'write',
    "subjectIds" TEXT NOT NULL DEFAULT '',
    "levelIds" TEXT NOT NULL DEFAULT '',
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "lastUsedAt" TIMESTAMP(3),

    CONSTRAINT "McpOAuthGrant_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Invite" (
    "id" TEXT NOT NULL,
    "tokenHash" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "institutionId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "usedAt" TIMESTAMP(3),

    CONSTRAINT "Invite_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AccessLink" (
    "id" TEXT NOT NULL,
    "ownerId" TEXT NOT NULL,
    "teacherId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "role" TEXT NOT NULL,
    "tokenHash" TEXT,
    "tokenSealed" TEXT NOT NULL DEFAULT '',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "lastUsedAt" TIMESTAMP(3),

    CONSTRAINT "AccessLink_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Subject" (
    "id" TEXT NOT NULL,
    "ownerId" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "key" TEXT NOT NULL,
    "kind" TEXT NOT NULL DEFAULT 'SCHOOL',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Subject_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Level" (
    "id" TEXT NOT NULL,
    "ownerId" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "key" TEXT NOT NULL,
    "order" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Level_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Classroom" (
    "id" TEXT NOT NULL,
    "ownerId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "academicYearId" TEXT,
    "level" TEXT NOT NULL DEFAULT '',
    "levelId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "mentorId" TEXT,
    "archivedAt" TIMESTAMP(3),

    CONSTRAINT "Classroom_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "StudentPlacement" (
    "id" TEXT NOT NULL,
    "studentId" TEXT NOT NULL,
    "classroomId" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "startsOn" TEXT NOT NULL,
    "endsOn" TEXT,

    CONSTRAINT "StudentPlacement_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ClassMember" (
    "id" TEXT NOT NULL,
    "ownerId" TEXT NOT NULL,
    "classroomId" TEXT NOT NULL,
    "studentId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ClassMember_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Student" (
    "id" TEXT NOT NULL,
    "ownerId" TEXT NOT NULL,
    "classroomId" TEXT,
    "studentNo" TEXT NOT NULL,
    "firstName" TEXT NOT NULL,
    "lastName" TEXT NOT NULL,
    "phone" TEXT NOT NULL DEFAULT '',
    "parentName" TEXT NOT NULL DEFAULT '',
    "parentPhone" TEXT NOT NULL DEFAULT '',
    "external" BOOLEAN NOT NULL DEFAULT false,
    "parentTokenHash" TEXT,
    "parentTokenSealed" TEXT,
    "parentSharedAt" TIMESTAMP(3),
    "parentViewedAt" TIMESTAMP(3),
    "parentNote" TEXT NOT NULL DEFAULT '',
    "priorCredit" INTEGER,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Student_pkey" PRIMARY KEY ("id")
);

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

    CONSTRAINT "StudentPeriodCourse_pkey" PRIMARY KEY ("academicYearId","term","studentId","subjectId")
);

-- CreateTable
CREATE TABLE "StudentAolLogin" (
    "studentId" TEXT NOT NULL,
    "schoolNo" TEXT NOT NULL,
    "passwordSealed" TEXT NOT NULL,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "lastSyncAt" TIMESTAMP(3),
    "lastSyncError" TEXT NOT NULL DEFAULT '',
    "lastAolName" TEXT NOT NULL DEFAULT '',

    CONSTRAINT "StudentAolLogin_pkey" PRIMARY KEY ("studentId")
);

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
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "StudentExamSession_pkey" PRIMARY KEY ("studentId","academicYearId","term","session")
);

-- CreateTable
CREATE TABLE "OfficialExamResult" (
    "academicYearId" TEXT NOT NULL,
    "term" INTEGER NOT NULL,
    "studentId" TEXT NOT NULL,
    "subjectId" TEXT NOT NULL,
    "score" INTEGER,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "OfficialExamResult_pkey" PRIMARY KEY ("academicYearId","term","studentId","subjectId")
);

-- CreateTable
CREATE TABLE "Exam" (
    "id" TEXT NOT NULL,
    "ownerId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "type" TEXT NOT NULL,
    "date" TIMESTAMP(3) NOT NULL,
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
    "solutionTokenHash" TEXT,
    "solutionTokenSealed" TEXT,
    "solutionsOpen" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Exam_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ExamPersonalization" (
    "examId" TEXT NOT NULL,
    "academicYear" INTEGER NOT NULL,
    "term" INTEGER NOT NULL,
    "formVersion" INTEGER NOT NULL,
    "subjects" TEXT NOT NULL,
    "questions" TEXT NOT NULL,
    "requestKey" TEXT NOT NULL,
    "archivedAt" TIMESTAMP(3),

    CONSTRAINT "ExamPersonalization_pkey" PRIMARY KEY ("examId")
);

-- CreateTable
CREATE TABLE "PeriodExamDraft" (
    "id" TEXT NOT NULL,
    "ownerId" TEXT NOT NULL,
    "data" TEXT NOT NULL,
    "revision" INTEGER NOT NULL DEFAULT 1,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "PeriodExamDraft_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ExamParticipant" (
    "examId" TEXT NOT NULL,
    "studentId" TEXT NOT NULL,
    "studentNo" TEXT NOT NULL,
    "studentName" TEXT NOT NULL,
    "subjectIds" TEXT NOT NULL,
    "answers" TEXT,
    "gradedAt" TIMESTAMP(3),

    CONSTRAINT "ExamParticipant_pkey" PRIMARY KEY ("examId","studentId")
);

-- CreateTable
CREATE TABLE "ExamQuestionImage" (
    "examId" TEXT NOT NULL,
    "itemId" TEXT NOT NULL,
    "mime" TEXT NOT NULL,
    "data" BYTEA NOT NULL,

    CONSTRAINT "ExamQuestionImage_pkey" PRIMARY KEY ("examId","itemId")
);

-- CreateTable
CREATE TABLE "ExamResult" (
    "id" TEXT NOT NULL,
    "examId" TEXT NOT NULL,
    "studentId" TEXT NOT NULL,
    "booklet" TEXT NOT NULL DEFAULT 'A',
    "answers" TEXT NOT NULL,
    "stats" TEXT NOT NULL,
    "totalNet" DOUBLE PRECISION NOT NULL,
    "score" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "source" TEXT NOT NULL DEFAULT 'MANUAL',
    "solutionTokenHash" TEXT,
    "solutionTokenSealed" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ExamResult_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Homework" (
    "id" TEXT NOT NULL,
    "ownerId" TEXT NOT NULL,
    "classroomId" TEXT NOT NULL,
    "subject" TEXT NOT NULL,
    "subjectId" TEXT,
    "title" TEXT NOT NULL,
    "description" TEXT NOT NULL DEFAULT '',
    "assignedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "dueDate" TIMESTAMP(3) NOT NULL,
    "kind" TEXT NOT NULL DEFAULT 'HOMEWORK',
    "planItemId" TEXT,
    "planTopic" TEXT NOT NULL DEFAULT '',
    "individual" BOOLEAN NOT NULL DEFAULT false,
    "seriesId" TEXT,
    "round" INTEGER NOT NULL DEFAULT 1,

    CONSTRAINT "Homework_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "HomeworkItem" (
    "id" TEXT NOT NULL,
    "homeworkId" TEXT NOT NULL,
    "text" TEXT NOT NULL,
    "order" INTEGER NOT NULL,

    CONSTRAINT "HomeworkItem_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "HomeworkItemCheck" (
    "itemId" TEXT NOT NULL,
    "studentId" TEXT NOT NULL,
    "doneAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "HomeworkItemCheck_pkey" PRIMARY KEY ("itemId","studentId")
);

-- CreateTable
CREATE TABLE "HomeworkStatus" (
    "id" TEXT NOT NULL,
    "homeworkId" TEXT NOT NULL,
    "studentId" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'PENDING',
    "note" TEXT NOT NULL DEFAULT '',

    CONSTRAINT "HomeworkStatus_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Teacher" (
    "id" TEXT NOT NULL,
    "ownerId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "branch" TEXT NOT NULL,
    "role" TEXT NOT NULL DEFAULT 'TEACHER',
    "archivedAt" TIMESTAMP(3),

    CONSTRAINT "Teacher_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Course" (
    "id" TEXT NOT NULL,
    "ownerId" TEXT NOT NULL,
    "classroomId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "subjectId" TEXT,
    "kind" TEXT NOT NULL DEFAULT 'SCHOOL',
    "teacherId" TEXT,
    "external" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "archivedAt" TIMESTAMP(3),

    CONSTRAINT "Course_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ScheduleSlot" (
    "id" TEXT NOT NULL,
    "ownerId" TEXT NOT NULL,
    "classroomId" TEXT NOT NULL,
    "teacherId" TEXT NOT NULL,
    "subject" TEXT NOT NULL,
    "courseId" TEXT,
    "lessonType" TEXT NOT NULL DEFAULT 'GRUP',
    "dayOfWeek" INTEGER NOT NULL,
    "startTime" TEXT NOT NULL,
    "endTime" TEXT NOT NULL,

    CONSTRAINT "ScheduleSlot_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "LessonSession" (
    "id" TEXT NOT NULL,
    "ownerId" TEXT NOT NULL,
    "slotId" TEXT,
    "classroomId" TEXT NOT NULL,
    "teacherId" TEXT NOT NULL,
    "subject" TEXT NOT NULL,
    "lessonType" TEXT NOT NULL DEFAULT 'GRUP',
    "date" TEXT NOT NULL,
    "startTime" TEXT NOT NULL,
    "endTime" TEXT NOT NULL,

    CONSTRAINT "LessonSession_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Attendance" (
    "id" TEXT NOT NULL,
    "sessionId" TEXT NOT NULL,
    "studentId" TEXT NOT NULL,
    "status" TEXT NOT NULL,
    "lateMinutes" INTEGER,

    CONSTRAINT "Attendance_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CalendarEvent" (
    "id" TEXT NOT NULL,
    "ownerId" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "kind" TEXT NOT NULL DEFAULT 'EVENT',
    "startDate" TEXT NOT NULL,
    "endDate" TEXT NOT NULL,
    "classroomId" TEXT,
    "note" TEXT NOT NULL DEFAULT '',
    "parentVisible" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "CalendarEvent_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "LessonPlan" (
    "id" TEXT NOT NULL,
    "ownerId" TEXT NOT NULL,
    "classroomId" TEXT NOT NULL,
    "subject" TEXT NOT NULL,
    "subjectId" TEXT,
    "curriculumLevelId" TEXT,
    "year" INTEGER NOT NULL,
    "startDate" TEXT NOT NULL,
    "source" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "LessonPlan_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PlanItem" (
    "id" TEXT NOT NULL,
    "planId" TEXT NOT NULL,
    "order" INTEGER NOT NULL,
    "topic" TEXT NOT NULL,
    "unit" TEXT NOT NULL DEFAULT '',
    "curriculumTopicId" TEXT,
    "week" TEXT NOT NULL,
    "endWeek" TEXT NOT NULL,
    "doneDate" TEXT,
    "sessionId" TEXT,

    CONSTRAINT "PlanItem_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ExtraTopic" (
    "id" TEXT NOT NULL,
    "ownerId" TEXT NOT NULL,
    "classroomId" TEXT NOT NULL,
    "subject" TEXT NOT NULL,
    "subjectId" TEXT,
    "topic" TEXT NOT NULL,
    "date" TEXT NOT NULL,
    "sessionId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ExtraTopic_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "QuestionSource" (
    "id" TEXT NOT NULL,
    "ownerId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "files" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "QuestionSource_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "QuestionItem" (
    "id" TEXT NOT NULL,
    "ownerId" TEXT NOT NULL,
    "personalQuestionId" TEXT,
    "withdrawnByAuthorAt" TIMESTAMP(3),
    "sourceId" TEXT,
    "page" INTEGER,
    "crop" TEXT NOT NULL DEFAULT '',
    "curriculumTopicId" TEXT,
    "archivedAt" TIMESTAMP(3),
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
    "aiBy" TEXT NOT NULL DEFAULT '',
    "agentNote" TEXT NOT NULL DEFAULT '',
    "basis" TEXT NOT NULL DEFAULT '',
    "answerBy" TEXT NOT NULL DEFAULT '',
    "agentFilled" TEXT NOT NULL DEFAULT '',
    "transcript" TEXT NOT NULL DEFAULT '',
    "transcriptBy" TEXT NOT NULL DEFAULT '',
    "imageHash" TEXT NOT NULL DEFAULT '',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "QuestionItem_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "QuestionPublication" (
    "questionId" TEXT NOT NULL,
    "ownerId" TEXT NOT NULL,
    "subject" TEXT NOT NULL,
    "grade" TEXT NOT NULL DEFAULT '',
    "type" TEXT NOT NULL,
    "content" TEXT NOT NULL,
    "imageKey" TEXT NOT NULL DEFAULT '',
    "publishedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "QuestionPublication_pkey" PRIMARY KEY ("questionId")
);

-- CreateTable
CREATE TABLE "CurriculumTopic" (
    "id" TEXT NOT NULL,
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

    CONSTRAINT "CurriculumTopic_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Setting" (
    "ownerId" TEXT NOT NULL,
    "key" TEXT NOT NULL,
    "value" TEXT NOT NULL,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Setting_pkey" PRIMARY KEY ("ownerId","key")
);

-- CreateTable
CREATE TABLE "ParentDispatch" (
    "id" TEXT NOT NULL,
    "ownerId" TEXT NOT NULL,
    "studentId" TEXT NOT NULL,
    "weekStart" TEXT NOT NULL,
    "note" TEXT NOT NULL DEFAULT '',
    "channel" TEXT NOT NULL DEFAULT '',
    "message" TEXT NOT NULL DEFAULT '',
    "sentAt" TIMESTAMP(3),
    "confirmedAt" TIMESTAMP(3),
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ParentDispatch_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AbsenceNotice" (
    "id" TEXT NOT NULL,
    "ownerId" TEXT NOT NULL,
    "studentId" TEXT NOT NULL,
    "date" TEXT NOT NULL,
    "channel" TEXT NOT NULL DEFAULT '',
    "message" TEXT NOT NULL DEFAULT '',
    "sentAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AbsenceNotice_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Rubric" (
    "id" TEXT NOT NULL,
    "ownerId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "kind" TEXT NOT NULL DEFAULT '',
    "criteria" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Rubric_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Assessment" (
    "id" TEXT NOT NULL,
    "ownerId" TEXT NOT NULL,
    "courseId" TEXT NOT NULL,
    "teacherId" TEXT,
    "date" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "type" TEXT NOT NULL,
    "rubricName" TEXT NOT NULL DEFAULT '',
    "criteria" TEXT NOT NULL,
    "maxTotal" INTEGER NOT NULL,
    "planItemId" TEXT,
    "planTopic" TEXT NOT NULL DEFAULT '',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Assessment_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AssessmentScore" (
    "id" TEXT NOT NULL,
    "assessmentId" TEXT NOT NULL,
    "studentId" TEXT NOT NULL,
    "scores" TEXT NOT NULL DEFAULT '[]',
    "total" DOUBLE PRECISION,
    "percent" DOUBLE PRECISION,
    "note" TEXT NOT NULL DEFAULT '',
    "absent" BOOLEAN NOT NULL DEFAULT false,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "AssessmentScore_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SupportTicket" (
    "id" TEXT NOT NULL,
    "institutionId" TEXT NOT NULL,
    "userId" TEXT,
    "subject" TEXT NOT NULL,
    "category" TEXT NOT NULL DEFAULT 'QUESTION',
    "status" TEXT NOT NULL DEFAULT 'OPEN',
    "page" TEXT NOT NULL DEFAULT '',
    "lastMessageAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "adminReadAt" TIMESTAMP(3),
    "requesterReadAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "SupportTicket_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SupportMessage" (
    "id" TEXT NOT NULL,
    "ticketId" TEXT NOT NULL,
    "authorId" TEXT,
    "fromAdmin" BOOLEAN NOT NULL DEFAULT false,
    "body" TEXT NOT NULL,
    "images" TEXT NOT NULL DEFAULT '[]',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "SupportMessage_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "User_email_key" ON "User"("email");

-- CreateIndex
CREATE UNIQUE INDEX "User_passwordLinkHash_key" ON "User"("passwordLinkHash");

-- CreateIndex
CREATE INDEX "Institution_groupId_idx" ON "Institution"("groupId");

-- CreateIndex
CREATE UNIQUE INDEX "AcademicYear_ownerId_year_key" ON "AcademicYear"("ownerId", "year");

-- CreateIndex
CREATE INDEX "AcademicTerm_academicYearId_startsOn_idx" ON "AcademicTerm"("academicYearId", "startsOn");

-- CreateIndex
CREATE INDEX "SchoolGrade_studentId_idx" ON "SchoolGrade"("studentId");

-- CreateIndex
CREATE UNIQUE INDEX "SchoolGrade_termId_studentId_subjectId_key" ON "SchoolGrade"("termId", "studentId", "subjectId");

-- CreateIndex
CREATE UNIQUE INDEX "SchoolAbsence_termId_studentId_key" ON "SchoolAbsence"("termId", "studentId");

-- CreateIndex
CREATE INDEX "TermReportNote_ownerId_idx" ON "TermReportNote"("ownerId");

-- CreateIndex
CREATE UNIQUE INDEX "TermReportNote_termId_studentId_key" ON "TermReportNote"("termId", "studentId");

-- CreateIndex
CREATE INDEX "TermReportComment_ownerId_termId_idx" ON "TermReportComment"("ownerId", "termId");

-- CreateIndex
CREATE INDEX "TermReportComment_studentId_idx" ON "TermReportComment"("studentId");

-- CreateIndex
CREATE INDEX "TermReportComment_teacherId_idx" ON "TermReportComment"("teacherId");

-- CreateIndex
CREATE UNIQUE INDEX "TermReportComment_termId_studentId_sourceKey_key" ON "TermReportComment"("termId", "studentId", "sourceKey");

-- CreateIndex
CREATE INDEX "LevelDecision_ownerId_idx" ON "LevelDecision"("ownerId");

-- CreateIndex
CREATE UNIQUE INDEX "LevelDecision_academicYearId_studentId_key" ON "LevelDecision"("academicYearId", "studentId");

-- CreateIndex
CREATE INDEX "InstitutionMembership_institutionId_role_idx" ON "InstitutionMembership"("institutionId", "role");

-- CreateIndex
CREATE UNIQUE INDEX "InstitutionMembership_institutionId_teacherId_key" ON "InstitutionMembership"("institutionId", "teacherId");

-- CreateIndex
CREATE UNIQUE INDEX "PlatformAdmin_userId_key" ON "PlatformAdmin"("userId");

-- CreateIndex
CREATE INDEX "PersonalQuestion_userId_updatedAt_idx" ON "PersonalQuestion"("userId", "updatedAt");

-- CreateIndex
CREATE INDEX "PersonalQuestion_institutionId_requestedAt_idx" ON "PersonalQuestion"("institutionId", "requestedAt");

-- CreateIndex
CREATE UNIQUE INDEX "ApiKey_hash_key" ON "ApiKey"("hash");

-- CreateIndex
CREATE INDEX "ApiKey_ownerId_idx" ON "ApiKey"("ownerId");

-- CreateIndex
CREATE INDEX "McpOAuthClient_registrationExpiresAt_idx" ON "McpOAuthClient"("registrationExpiresAt");

-- CreateIndex
CREATE UNIQUE INDEX "McpOAuthGrant_codeHash_key" ON "McpOAuthGrant"("codeHash");

-- CreateIndex
CREATE UNIQUE INDEX "McpOAuthGrant_usedCodeHash_key" ON "McpOAuthGrant"("usedCodeHash");

-- CreateIndex
CREATE UNIQUE INDEX "McpOAuthGrant_accessHash_key" ON "McpOAuthGrant"("accessHash");

-- CreateIndex
CREATE INDEX "McpOAuthGrant_ownerId_createdAt_idx" ON "McpOAuthGrant"("ownerId", "createdAt");

-- CreateIndex
CREATE INDEX "McpOAuthGrant_clientId_idx" ON "McpOAuthGrant"("clientId");

-- CreateIndex
CREATE INDEX "McpOAuthGrant_expiresAt_idx" ON "McpOAuthGrant"("expiresAt");

-- CreateIndex
CREATE UNIQUE INDEX "Invite_tokenHash_key" ON "Invite"("tokenHash");

-- CreateIndex
CREATE UNIQUE INDEX "Invite_userId_institutionId_key" ON "Invite"("userId", "institutionId");

-- CreateIndex
CREATE UNIQUE INDEX "AccessLink_teacherId_key" ON "AccessLink"("teacherId");

-- CreateIndex
CREATE UNIQUE INDEX "AccessLink_tokenHash_key" ON "AccessLink"("tokenHash");

-- CreateIndex
CREATE INDEX "AccessLink_ownerId_idx" ON "AccessLink"("ownerId");

-- CreateIndex
CREATE UNIQUE INDEX "Subject_ownerId_code_key" ON "Subject"("ownerId", "code");

-- CreateIndex
CREATE UNIQUE INDEX "Subject_ownerId_key_key" ON "Subject"("ownerId", "key");

-- CreateIndex
CREATE UNIQUE INDEX "Level_ownerId_code_key" ON "Level"("ownerId", "code");

-- CreateIndex
CREATE UNIQUE INDEX "Level_ownerId_key_key" ON "Level"("ownerId", "key");

-- CreateIndex
CREATE INDEX "Classroom_academicYearId_idx" ON "Classroom"("academicYearId");

-- CreateIndex
CREATE UNIQUE INDEX "Classroom_ownerId_academicYearId_name_key" ON "Classroom"("ownerId", "academicYearId", "name");

-- CreateIndex
CREATE INDEX "StudentPlacement_studentId_kind_startsOn_idx" ON "StudentPlacement"("studentId", "kind", "startsOn");

-- CreateIndex
CREATE INDEX "StudentPlacement_classroomId_kind_idx" ON "StudentPlacement"("classroomId", "kind");

-- CreateIndex
CREATE UNIQUE INDEX "StudentPlacement_studentId_classroomId_kind_startsOn_key" ON "StudentPlacement"("studentId", "classroomId", "kind", "startsOn");

-- CreateIndex
CREATE INDEX "ClassMember_studentId_idx" ON "ClassMember"("studentId");

-- CreateIndex
CREATE UNIQUE INDEX "ClassMember_classroomId_studentId_key" ON "ClassMember"("classroomId", "studentId");

-- CreateIndex
CREATE UNIQUE INDEX "Student_parentTokenHash_key" ON "Student"("parentTokenHash");

-- CreateIndex
CREATE INDEX "Student_classroomId_idx" ON "Student"("classroomId");

-- CreateIndex
CREATE UNIQUE INDEX "Student_ownerId_studentNo_key" ON "Student"("ownerId", "studentNo");

-- CreateIndex
CREATE INDEX "StudentPeriodCourse_studentId_idx" ON "StudentPeriodCourse"("studentId");

-- CreateIndex
CREATE INDEX "StudentPeriodCourse_subjectId_idx" ON "StudentPeriodCourse"("subjectId");

-- CreateIndex
CREATE INDEX "StudentExamSession_academicYearId_term_idx" ON "StudentExamSession"("academicYearId", "term");

-- CreateIndex
CREATE INDEX "OfficialExamResult_studentId_idx" ON "OfficialExamResult"("studentId");

-- CreateIndex
CREATE INDEX "OfficialExamResult_subjectId_idx" ON "OfficialExamResult"("subjectId");

-- CreateIndex
CREATE UNIQUE INDEX "Exam_solutionTokenHash_key" ON "Exam"("solutionTokenHash");

-- CreateIndex
CREATE INDEX "Exam_ownerId_date_idx" ON "Exam"("ownerId", "date");

-- CreateIndex
CREATE INDEX "Exam_targetStudentId_idx" ON "Exam"("targetStudentId");

-- CreateIndex
CREATE UNIQUE INDEX "ExamPersonalization_requestKey_key" ON "ExamPersonalization"("requestKey");

-- CreateIndex
CREATE INDEX "PeriodExamDraft_ownerId_updatedAt_idx" ON "PeriodExamDraft"("ownerId", "updatedAt");

-- CreateIndex
CREATE INDEX "ExamParticipant_studentId_idx" ON "ExamParticipant"("studentId");

-- CreateIndex
CREATE UNIQUE INDEX "ExamResult_solutionTokenHash_key" ON "ExamResult"("solutionTokenHash");

-- CreateIndex
CREATE INDEX "ExamResult_studentId_idx" ON "ExamResult"("studentId");

-- CreateIndex
CREATE UNIQUE INDEX "ExamResult_examId_studentId_key" ON "ExamResult"("examId", "studentId");

-- CreateIndex
CREATE INDEX "Homework_seriesId_idx" ON "Homework"("seriesId");

-- CreateIndex
CREATE INDEX "Homework_ownerId_dueDate_idx" ON "Homework"("ownerId", "dueDate");

-- CreateIndex
CREATE INDEX "Homework_classroomId_idx" ON "Homework"("classroomId");

-- CreateIndex
CREATE INDEX "HomeworkItem_homeworkId_idx" ON "HomeworkItem"("homeworkId");

-- CreateIndex
CREATE INDEX "HomeworkItemCheck_studentId_idx" ON "HomeworkItemCheck"("studentId");

-- CreateIndex
CREATE INDEX "HomeworkStatus_studentId_idx" ON "HomeworkStatus"("studentId");

-- CreateIndex
CREATE UNIQUE INDEX "HomeworkStatus_homeworkId_studentId_key" ON "HomeworkStatus"("homeworkId", "studentId");

-- CreateIndex
CREATE INDEX "Teacher_ownerId_idx" ON "Teacher"("ownerId");

-- CreateIndex
CREATE INDEX "Course_ownerId_idx" ON "Course"("ownerId");

-- CreateIndex
CREATE UNIQUE INDEX "Course_classroomId_name_key" ON "Course"("classroomId", "name");

-- CreateIndex
CREATE UNIQUE INDEX "Course_classroomId_subjectId_key" ON "Course"("classroomId", "subjectId");

-- CreateIndex
CREATE INDEX "ScheduleSlot_ownerId_dayOfWeek_idx" ON "ScheduleSlot"("ownerId", "dayOfWeek");

-- CreateIndex
CREATE INDEX "ScheduleSlot_classroomId_idx" ON "ScheduleSlot"("classroomId");

-- CreateIndex
CREATE INDEX "ScheduleSlot_teacherId_idx" ON "ScheduleSlot"("teacherId");

-- CreateIndex
CREATE INDEX "LessonSession_ownerId_date_idx" ON "LessonSession"("ownerId", "date");

-- CreateIndex
CREATE INDEX "LessonSession_classroomId_idx" ON "LessonSession"("classroomId");

-- CreateIndex
CREATE INDEX "LessonSession_teacherId_idx" ON "LessonSession"("teacherId");

-- CreateIndex
CREATE UNIQUE INDEX "LessonSession_slotId_date_key" ON "LessonSession"("slotId", "date");

-- CreateIndex
CREATE INDEX "Attendance_studentId_idx" ON "Attendance"("studentId");

-- CreateIndex
CREATE UNIQUE INDEX "Attendance_sessionId_studentId_key" ON "Attendance"("sessionId", "studentId");

-- CreateIndex
CREATE INDEX "CalendarEvent_ownerId_startDate_idx" ON "CalendarEvent"("ownerId", "startDate");

-- CreateIndex
CREATE INDEX "LessonPlan_curriculumLevelId_idx" ON "LessonPlan"("curriculumLevelId");

-- CreateIndex
CREATE UNIQUE INDEX "LessonPlan_ownerId_classroomId_subject_year_key" ON "LessonPlan"("ownerId", "classroomId", "subject", "year");

-- CreateIndex
CREATE INDEX "PlanItem_planId_order_idx" ON "PlanItem"("planId", "order");

-- CreateIndex
CREATE INDEX "PlanItem_curriculumTopicId_idx" ON "PlanItem"("curriculumTopicId");

-- CreateIndex
CREATE INDEX "ExtraTopic_ownerId_classroomId_date_idx" ON "ExtraTopic"("ownerId", "classroomId", "date");

-- CreateIndex
CREATE INDEX "ExtraTopic_subjectId_idx" ON "ExtraTopic"("subjectId");

-- CreateIndex
CREATE INDEX "QuestionSource_ownerId_idx" ON "QuestionSource"("ownerId");

-- CreateIndex
CREATE UNIQUE INDEX "QuestionItem_personalQuestionId_key" ON "QuestionItem"("personalQuestionId");

-- CreateIndex
CREATE INDEX "QuestionItem_ownerId_subject_idx" ON "QuestionItem"("ownerId", "subject");

-- CreateIndex
CREATE INDEX "QuestionItem_subjectId_idx" ON "QuestionItem"("subjectId");

-- CreateIndex
CREATE INDEX "QuestionPublication_publishedAt_idx" ON "QuestionPublication"("publishedAt");

-- CreateIndex
CREATE INDEX "CurriculumTopic_ownerId_subject_grade_idx" ON "CurriculumTopic"("ownerId", "subject", "grade");

-- CreateIndex
CREATE INDEX "ParentDispatch_ownerId_weekStart_idx" ON "ParentDispatch"("ownerId", "weekStart");

-- CreateIndex
CREATE UNIQUE INDEX "ParentDispatch_studentId_weekStart_key" ON "ParentDispatch"("studentId", "weekStart");

-- CreateIndex
CREATE INDEX "AbsenceNotice_ownerId_date_idx" ON "AbsenceNotice"("ownerId", "date");

-- CreateIndex
CREATE UNIQUE INDEX "AbsenceNotice_studentId_date_key" ON "AbsenceNotice"("studentId", "date");

-- CreateIndex
CREATE INDEX "Rubric_ownerId_idx" ON "Rubric"("ownerId");

-- CreateIndex
CREATE INDEX "Assessment_ownerId_date_idx" ON "Assessment"("ownerId", "date");

-- CreateIndex
CREATE INDEX "Assessment_courseId_idx" ON "Assessment"("courseId");

-- CreateIndex
CREATE INDEX "AssessmentScore_studentId_idx" ON "AssessmentScore"("studentId");

-- CreateIndex
CREATE UNIQUE INDEX "AssessmentScore_assessmentId_studentId_key" ON "AssessmentScore"("assessmentId", "studentId");

-- CreateIndex
CREATE INDEX "SupportTicket_institutionId_lastMessageAt_idx" ON "SupportTicket"("institutionId", "lastMessageAt");

-- CreateIndex
CREATE INDEX "SupportTicket_status_lastMessageAt_idx" ON "SupportTicket"("status", "lastMessageAt");

-- CreateIndex
CREATE INDEX "SupportMessage_ticketId_createdAt_idx" ON "SupportMessage"("ticketId", "createdAt");

-- AddForeignKey
ALTER TABLE "Institution" ADD CONSTRAINT "Institution_groupId_fkey" FOREIGN KEY ("groupId") REFERENCES "InstitutionGroup"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SampleInstitution" ADD CONSTRAINT "SampleInstitution_institutionId_fkey" FOREIGN KEY ("institutionId") REFERENCES "Institution"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AcademicYear" ADD CONSTRAINT "AcademicYear_ownerId_fkey" FOREIGN KEY ("ownerId") REFERENCES "Institution"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AcademicTerm" ADD CONSTRAINT "AcademicTerm_academicYearId_fkey" FOREIGN KEY ("academicYearId") REFERENCES "AcademicYear"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SchoolGrade" ADD CONSTRAINT "SchoolGrade_termId_fkey" FOREIGN KEY ("termId") REFERENCES "AcademicTerm"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SchoolGrade" ADD CONSTRAINT "SchoolGrade_studentId_fkey" FOREIGN KEY ("studentId") REFERENCES "Student"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SchoolGrade" ADD CONSTRAINT "SchoolGrade_subjectId_fkey" FOREIGN KEY ("subjectId") REFERENCES "Subject"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SchoolAbsence" ADD CONSTRAINT "SchoolAbsence_termId_fkey" FOREIGN KEY ("termId") REFERENCES "AcademicTerm"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SchoolAbsence" ADD CONSTRAINT "SchoolAbsence_studentId_fkey" FOREIGN KEY ("studentId") REFERENCES "Student"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TermReportNote" ADD CONSTRAINT "TermReportNote_termId_fkey" FOREIGN KEY ("termId") REFERENCES "AcademicTerm"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TermReportNote" ADD CONSTRAINT "TermReportNote_studentId_fkey" FOREIGN KEY ("studentId") REFERENCES "Student"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TermReportComment" ADD CONSTRAINT "TermReportComment_termId_fkey" FOREIGN KEY ("termId") REFERENCES "AcademicTerm"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TermReportComment" ADD CONSTRAINT "TermReportComment_studentId_fkey" FOREIGN KEY ("studentId") REFERENCES "Student"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LevelDecision" ADD CONSTRAINT "LevelDecision_academicYearId_fkey" FOREIGN KEY ("academicYearId") REFERENCES "AcademicYear"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LevelDecision" ADD CONSTRAINT "LevelDecision_studentId_fkey" FOREIGN KEY ("studentId") REFERENCES "Student"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AcademicYearExclusion" ADD CONSTRAINT "AcademicYearExclusion_academicYearId_fkey" FOREIGN KEY ("academicYearId") REFERENCES "AcademicYear"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AcademicYearExclusion" ADD CONSTRAINT "AcademicYearExclusion_studentId_fkey" FOREIGN KEY ("studentId") REFERENCES "Student"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "InstitutionMembership" ADD CONSTRAINT "InstitutionMembership_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "InstitutionMembership" ADD CONSTRAINT "InstitutionMembership_institutionId_fkey" FOREIGN KEY ("institutionId") REFERENCES "Institution"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PlatformAdmin" ADD CONSTRAINT "PlatformAdmin_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PersonalQuestion" ADD CONSTRAINT "PersonalQuestion_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PersonalQuestion" ADD CONSTRAINT "PersonalQuestion_institutionId_fkey" FOREIGN KEY ("institutionId") REFERENCES "Institution"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "McpOAuthGrant" ADD CONSTRAINT "McpOAuthGrant_clientId_fkey" FOREIGN KEY ("clientId") REFERENCES "McpOAuthClient"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "McpOAuthGrant" ADD CONSTRAINT "McpOAuthGrant_userId_ownerId_fkey" FOREIGN KEY ("userId", "ownerId") REFERENCES "InstitutionMembership"("userId", "institutionId") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Invite" ADD CONSTRAINT "Invite_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Invite" ADD CONSTRAINT "Invite_institutionId_fkey" FOREIGN KEY ("institutionId") REFERENCES "Institution"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Classroom" ADD CONSTRAINT "Classroom_academicYearId_fkey" FOREIGN KEY ("academicYearId") REFERENCES "AcademicYear"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Classroom" ADD CONSTRAINT "Classroom_levelId_fkey" FOREIGN KEY ("levelId") REFERENCES "Level"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Classroom" ADD CONSTRAINT "Classroom_mentorId_fkey" FOREIGN KEY ("mentorId") REFERENCES "Teacher"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StudentPlacement" ADD CONSTRAINT "StudentPlacement_studentId_fkey" FOREIGN KEY ("studentId") REFERENCES "Student"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StudentPlacement" ADD CONSTRAINT "StudentPlacement_classroomId_fkey" FOREIGN KEY ("classroomId") REFERENCES "Classroom"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ClassMember" ADD CONSTRAINT "ClassMember_classroomId_fkey" FOREIGN KEY ("classroomId") REFERENCES "Classroom"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ClassMember" ADD CONSTRAINT "ClassMember_studentId_fkey" FOREIGN KEY ("studentId") REFERENCES "Student"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Student" ADD CONSTRAINT "Student_classroomId_fkey" FOREIGN KEY ("classroomId") REFERENCES "Classroom"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StudentPeriodCourse" ADD CONSTRAINT "StudentPeriodCourse_academicYearId_fkey" FOREIGN KEY ("academicYearId") REFERENCES "AcademicYear"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StudentPeriodCourse" ADD CONSTRAINT "StudentPeriodCourse_studentId_fkey" FOREIGN KEY ("studentId") REFERENCES "Student"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StudentPeriodCourse" ADD CONSTRAINT "StudentPeriodCourse_subjectId_fkey" FOREIGN KEY ("subjectId") REFERENCES "Subject"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StudentAolLogin" ADD CONSTRAINT "StudentAolLogin_studentId_fkey" FOREIGN KEY ("studentId") REFERENCES "Student"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StudentExamSession" ADD CONSTRAINT "StudentExamSession_studentId_fkey" FOREIGN KEY ("studentId") REFERENCES "Student"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StudentExamSession" ADD CONSTRAINT "StudentExamSession_academicYearId_fkey" FOREIGN KEY ("academicYearId") REFERENCES "AcademicYear"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "OfficialExamResult" ADD CONSTRAINT "OfficialExamResult_academicYearId_fkey" FOREIGN KEY ("academicYearId") REFERENCES "AcademicYear"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "OfficialExamResult" ADD CONSTRAINT "OfficialExamResult_studentId_fkey" FOREIGN KEY ("studentId") REFERENCES "Student"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "OfficialExamResult" ADD CONSTRAINT "OfficialExamResult_subjectId_fkey" FOREIGN KEY ("subjectId") REFERENCES "Subject"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Exam" ADD CONSTRAINT "Exam_courseId_fkey" FOREIGN KEY ("courseId") REFERENCES "Course"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Exam" ADD CONSTRAINT "Exam_targetStudentId_fkey" FOREIGN KEY ("targetStudentId") REFERENCES "Student"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ExamPersonalization" ADD CONSTRAINT "ExamPersonalization_examId_fkey" FOREIGN KEY ("examId") REFERENCES "Exam"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PeriodExamDraft" ADD CONSTRAINT "PeriodExamDraft_ownerId_fkey" FOREIGN KEY ("ownerId") REFERENCES "Institution"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ExamParticipant" ADD CONSTRAINT "ExamParticipant_examId_fkey" FOREIGN KEY ("examId") REFERENCES "ExamPersonalization"("examId") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ExamParticipant" ADD CONSTRAINT "ExamParticipant_studentId_fkey" FOREIGN KEY ("studentId") REFERENCES "Student"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ExamQuestionImage" ADD CONSTRAINT "ExamQuestionImage_examId_fkey" FOREIGN KEY ("examId") REFERENCES "ExamPersonalization"("examId") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ExamResult" ADD CONSTRAINT "ExamResult_examId_fkey" FOREIGN KEY ("examId") REFERENCES "Exam"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ExamResult" ADD CONSTRAINT "ExamResult_studentId_fkey" FOREIGN KEY ("studentId") REFERENCES "Student"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Homework" ADD CONSTRAINT "Homework_classroomId_fkey" FOREIGN KEY ("classroomId") REFERENCES "Classroom"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Homework" ADD CONSTRAINT "Homework_subjectId_fkey" FOREIGN KEY ("subjectId") REFERENCES "Subject"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "HomeworkItem" ADD CONSTRAINT "HomeworkItem_homeworkId_fkey" FOREIGN KEY ("homeworkId") REFERENCES "Homework"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "HomeworkItemCheck" ADD CONSTRAINT "HomeworkItemCheck_itemId_fkey" FOREIGN KEY ("itemId") REFERENCES "HomeworkItem"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "HomeworkItemCheck" ADD CONSTRAINT "HomeworkItemCheck_studentId_fkey" FOREIGN KEY ("studentId") REFERENCES "Student"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "HomeworkStatus" ADD CONSTRAINT "HomeworkStatus_homeworkId_fkey" FOREIGN KEY ("homeworkId") REFERENCES "Homework"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "HomeworkStatus" ADD CONSTRAINT "HomeworkStatus_studentId_fkey" FOREIGN KEY ("studentId") REFERENCES "Student"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Course" ADD CONSTRAINT "Course_classroomId_fkey" FOREIGN KEY ("classroomId") REFERENCES "Classroom"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Course" ADD CONSTRAINT "Course_subjectId_fkey" FOREIGN KEY ("subjectId") REFERENCES "Subject"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Course" ADD CONSTRAINT "Course_teacherId_fkey" FOREIGN KEY ("teacherId") REFERENCES "Teacher"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ScheduleSlot" ADD CONSTRAINT "ScheduleSlot_classroomId_fkey" FOREIGN KEY ("classroomId") REFERENCES "Classroom"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ScheduleSlot" ADD CONSTRAINT "ScheduleSlot_teacherId_fkey" FOREIGN KEY ("teacherId") REFERENCES "Teacher"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ScheduleSlot" ADD CONSTRAINT "ScheduleSlot_courseId_fkey" FOREIGN KEY ("courseId") REFERENCES "Course"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LessonSession" ADD CONSTRAINT "LessonSession_slotId_fkey" FOREIGN KEY ("slotId") REFERENCES "ScheduleSlot"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LessonSession" ADD CONSTRAINT "LessonSession_classroomId_fkey" FOREIGN KEY ("classroomId") REFERENCES "Classroom"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LessonSession" ADD CONSTRAINT "LessonSession_teacherId_fkey" FOREIGN KEY ("teacherId") REFERENCES "Teacher"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Attendance" ADD CONSTRAINT "Attendance_sessionId_fkey" FOREIGN KEY ("sessionId") REFERENCES "LessonSession"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Attendance" ADD CONSTRAINT "Attendance_studentId_fkey" FOREIGN KEY ("studentId") REFERENCES "Student"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CalendarEvent" ADD CONSTRAINT "CalendarEvent_classroomId_fkey" FOREIGN KEY ("classroomId") REFERENCES "Classroom"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LessonPlan" ADD CONSTRAINT "LessonPlan_classroomId_fkey" FOREIGN KEY ("classroomId") REFERENCES "Classroom"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LessonPlan" ADD CONSTRAINT "LessonPlan_subjectId_fkey" FOREIGN KEY ("subjectId") REFERENCES "Subject"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LessonPlan" ADD CONSTRAINT "LessonPlan_curriculumLevelId_fkey" FOREIGN KEY ("curriculumLevelId") REFERENCES "Level"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PlanItem" ADD CONSTRAINT "PlanItem_planId_fkey" FOREIGN KEY ("planId") REFERENCES "LessonPlan"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PlanItem" ADD CONSTRAINT "PlanItem_curriculumTopicId_fkey" FOREIGN KEY ("curriculumTopicId") REFERENCES "CurriculumTopic"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ExtraTopic" ADD CONSTRAINT "ExtraTopic_classroomId_fkey" FOREIGN KEY ("classroomId") REFERENCES "Classroom"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ExtraTopic" ADD CONSTRAINT "ExtraTopic_subjectId_fkey" FOREIGN KEY ("subjectId") REFERENCES "Subject"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "QuestionItem" ADD CONSTRAINT "QuestionItem_personalQuestionId_fkey" FOREIGN KEY ("personalQuestionId") REFERENCES "PersonalQuestion"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "QuestionItem" ADD CONSTRAINT "QuestionItem_sourceId_fkey" FOREIGN KEY ("sourceId") REFERENCES "QuestionSource"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "QuestionItem" ADD CONSTRAINT "QuestionItem_subjectId_fkey" FOREIGN KEY ("subjectId") REFERENCES "Subject"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "QuestionItem" ADD CONSTRAINT "QuestionItem_levelId_fkey" FOREIGN KEY ("levelId") REFERENCES "Level"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "QuestionPublication" ADD CONSTRAINT "QuestionPublication_questionId_fkey" FOREIGN KEY ("questionId") REFERENCES "QuestionItem"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CurriculumTopic" ADD CONSTRAINT "CurriculumTopic_subjectId_fkey" FOREIGN KEY ("subjectId") REFERENCES "Subject"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CurriculumTopic" ADD CONSTRAINT "CurriculumTopic_levelId_fkey" FOREIGN KEY ("levelId") REFERENCES "Level"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ParentDispatch" ADD CONSTRAINT "ParentDispatch_studentId_fkey" FOREIGN KEY ("studentId") REFERENCES "Student"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AbsenceNotice" ADD CONSTRAINT "AbsenceNotice_studentId_fkey" FOREIGN KEY ("studentId") REFERENCES "Student"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Assessment" ADD CONSTRAINT "Assessment_courseId_fkey" FOREIGN KEY ("courseId") REFERENCES "Course"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AssessmentScore" ADD CONSTRAINT "AssessmentScore_assessmentId_fkey" FOREIGN KEY ("assessmentId") REFERENCES "Assessment"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AssessmentScore" ADD CONSTRAINT "AssessmentScore_studentId_fkey" FOREIGN KEY ("studentId") REFERENCES "Student"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SupportTicket" ADD CONSTRAINT "SupportTicket_institutionId_fkey" FOREIGN KEY ("institutionId") REFERENCES "Institution"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SupportTicket" ADD CONSTRAINT "SupportTicket_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SupportMessage" ADD CONSTRAINT "SupportMessage_ticketId_fkey" FOREIGN KEY ("ticketId") REFERENCES "SupportTicket"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SupportMessage" ADD CONSTRAINT "SupportMessage_authorId_fkey" FOREIGN KEY ("authorId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;


-- Partial unique indexes and CHECK constraints not expressible in schema.prisma
CREATE UNIQUE INDEX "AcademicYear_active_owner_key" ON "AcademicYear"("ownerId") WHERE "active" = true;
CREATE UNIQUE INDEX "Classroom_legacy_owner_name_key" ON "Classroom"("ownerId", "name") WHERE "academicYearId" IS NULL;
ALTER TABLE "PlatformAdmin" ADD CONSTRAINT "PlatformAdmin_id_check" CHECK ("id" = 1);
ALTER TABLE "StudentPlacement" ADD CONSTRAINT "StudentPlacement_kind_check" CHECK ("kind" IN ('MAIN', 'EXTRA'));
ALTER TABLE "StudentPlacement" ADD CONSTRAINT "StudentPlacement_endsOn_check" CHECK ("endsOn" IS NULL OR "endsOn" > "startsOn");
