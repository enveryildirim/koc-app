-- Girişsiz bağlantı anahtarları özet + şifreli kopya olarak saklanır (eski düz metin sütunlar açılışta taşınıp boşaltılır;
-- sonraki bir migration ile kaldırılacak). MCP bağlantısına yetki kapsamı (access, subjectIds, levelIds) ve
-- yapay zekâ sorusunda bağlantı etiketi (aiBy).

-- AlterTable
ALTER TABLE "Exam" ADD COLUMN "solutionTokenHash" TEXT;
ALTER TABLE "Exam" ADD COLUMN "solutionTokenSealed" TEXT;

-- AlterTable
ALTER TABLE "ExamResult" ADD COLUMN "solutionTokenHash" TEXT;
ALTER TABLE "ExamResult" ADD COLUMN "solutionTokenSealed" TEXT;

-- AlterTable
ALTER TABLE "Student" ADD COLUMN "parentTokenHash" TEXT;
ALTER TABLE "Student" ADD COLUMN "parentTokenSealed" TEXT;

-- RedefineTables
PRAGMA defer_foreign_keys=ON;
PRAGMA foreign_keys=OFF;
CREATE TABLE "new_AccessLink" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "ownerId" TEXT NOT NULL,
    "teacherId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "role" TEXT NOT NULL,
    "token" TEXT,
    "tokenHash" TEXT,
    "tokenSealed" TEXT NOT NULL DEFAULT '',
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "lastUsedAt" DATETIME
);
INSERT INTO "new_AccessLink" ("createdAt", "id", "lastUsedAt", "name", "ownerId", "role", "teacherId", "token") SELECT "createdAt", "id", "lastUsedAt", "name", "ownerId", "role", "teacherId", "token" FROM "AccessLink";
DROP TABLE "AccessLink";
ALTER TABLE "new_AccessLink" RENAME TO "AccessLink";
CREATE UNIQUE INDEX "AccessLink_teacherId_key" ON "AccessLink"("teacherId");
CREATE UNIQUE INDEX "AccessLink_token_key" ON "AccessLink"("token");
CREATE UNIQUE INDEX "AccessLink_tokenHash_key" ON "AccessLink"("tokenHash");
CREATE INDEX "AccessLink_ownerId_idx" ON "AccessLink"("ownerId");
CREATE TABLE "new_McpOAuthGrant" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "clientId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "ownerId" TEXT NOT NULL,
    "resource" TEXT NOT NULL,
    "redirectUri" TEXT NOT NULL,
    "challenge" TEXT NOT NULL,
    "codeHash" TEXT,
    "accessHash" TEXT,
    "accessExpiresAt" DATETIME,
    "refreshVersion" INTEGER NOT NULL DEFAULT 0,
    "access" TEXT NOT NULL DEFAULT 'write',
    "subjectIds" TEXT NOT NULL DEFAULT '',
    "levelIds" TEXT NOT NULL DEFAULT '',
    "expiresAt" DATETIME NOT NULL,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "lastUsedAt" DATETIME,
    CONSTRAINT "McpOAuthGrant_clientId_fkey" FOREIGN KEY ("clientId") REFERENCES "McpOAuthClient" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "McpOAuthGrant_userId_ownerId_fkey" FOREIGN KEY ("userId", "ownerId") REFERENCES "InstitutionMembership" ("userId", "institutionId") ON DELETE CASCADE ON UPDATE CASCADE
);
INSERT INTO "new_McpOAuthGrant" ("accessExpiresAt", "accessHash", "challenge", "clientId", "codeHash", "createdAt", "expiresAt", "id", "lastUsedAt", "ownerId", "redirectUri", "refreshVersion", "resource", "userId") SELECT "accessExpiresAt", "accessHash", "challenge", "clientId", "codeHash", "createdAt", "expiresAt", "id", "lastUsedAt", "ownerId", "redirectUri", "refreshVersion", "resource", "userId" FROM "McpOAuthGrant";
DROP TABLE "McpOAuthGrant";
ALTER TABLE "new_McpOAuthGrant" RENAME TO "McpOAuthGrant";
CREATE UNIQUE INDEX "McpOAuthGrant_codeHash_key" ON "McpOAuthGrant"("codeHash");
CREATE UNIQUE INDEX "McpOAuthGrant_accessHash_key" ON "McpOAuthGrant"("accessHash");
CREATE INDEX "McpOAuthGrant_ownerId_createdAt_idx" ON "McpOAuthGrant"("ownerId", "createdAt");
CREATE INDEX "McpOAuthGrant_clientId_idx" ON "McpOAuthGrant"("clientId");
CREATE INDEX "McpOAuthGrant_expiresAt_idx" ON "McpOAuthGrant"("expiresAt");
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
    "aiBy" TEXT NOT NULL DEFAULT '',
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
INSERT INTO "new_QuestionItem" ("agentNote", "answer", "answerBy", "archivedAt", "basis", "content", "createdAt", "crop", "curriculumTopicId", "difficulty", "explanation", "grade", "id", "imageHash", "imageKey", "level", "levelId", "needsReview", "origin", "ownerId", "page", "personalQuestionId", "searchText", "sourceId", "sourceNote", "subject", "subjectId", "text", "topic", "transcript", "transcriptBy", "type", "withdrawnByAuthorAt") SELECT "agentNote", "answer", "answerBy", "archivedAt", "basis", "content", "createdAt", "crop", "curriculumTopicId", "difficulty", "explanation", "grade", "id", "imageHash", "imageKey", "level", "levelId", "needsReview", "origin", "ownerId", "page", "personalQuestionId", "searchText", "sourceId", "sourceNote", "subject", "subjectId", "text", "topic", "transcript", "transcriptBy", "type", "withdrawnByAuthorAt" FROM "QuestionItem";
DROP TABLE "QuestionItem";
ALTER TABLE "new_QuestionItem" RENAME TO "QuestionItem";
CREATE UNIQUE INDEX "QuestionItem_personalQuestionId_key" ON "QuestionItem"("personalQuestionId");
CREATE INDEX "QuestionItem_ownerId_subject_idx" ON "QuestionItem"("ownerId", "subject");
CREATE INDEX "QuestionItem_subjectId_idx" ON "QuestionItem"("subjectId");
PRAGMA foreign_keys=ON;
PRAGMA defer_foreign_keys=OFF;

-- CreateIndex
CREATE UNIQUE INDEX "Exam_solutionTokenHash_key" ON "Exam"("solutionTokenHash");

-- CreateIndex
CREATE UNIQUE INDEX "ExamResult_solutionTokenHash_key" ON "ExamResult"("solutionTokenHash");

-- CreateIndex
CREATE UNIQUE INDEX "Student_parentTokenHash_key" ON "Student"("parentTokenHash");

