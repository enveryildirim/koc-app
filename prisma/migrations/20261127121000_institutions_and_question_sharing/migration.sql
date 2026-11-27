CREATE TABLE "Institution" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "name" TEXT NOT NULL,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE "InstitutionMembership" (
    "userId" TEXT NOT NULL,
    "institutionId" TEXT NOT NULL,
    "role" TEXT NOT NULL DEFAULT 'MEMBER',
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY ("userId", "institutionId"),
    CONSTRAINT "InstitutionMembership_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "InstitutionMembership_institutionId_fkey" FOREIGN KEY ("institutionId") REFERENCES "Institution" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE INDEX "InstitutionMembership_institutionId_role_idx" ON "InstitutionMembership"("institutionId", "role");

-- Keep the IDs that all existing institution data and file paths already use.
INSERT INTO "Institution" ("id", "name", "createdAt")
SELECT "id", "name", "createdAt" FROM "User";

INSERT INTO "InstitutionMembership" ("userId", "institutionId", "role", "createdAt")
SELECT "id", "id", 'OWNER', "createdAt" FROM "User";

CREATE TABLE "PlatformAdmin" (
    "id" INTEGER NOT NULL PRIMARY KEY DEFAULT 1 CHECK ("id" = 1),
    "userId" TEXT NOT NULL,
    CONSTRAINT "PlatformAdmin_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "PlatformAdmin_userId_key" ON "PlatformAdmin"("userId");

CREATE TABLE "PersonalQuestion" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "userId" TEXT NOT NULL,
    "subject" TEXT NOT NULL,
    "grade" TEXT NOT NULL DEFAULT '',
    "type" TEXT NOT NULL,
    "content" TEXT NOT NULL,
    "answer" TEXT NOT NULL DEFAULT '',
    "explanation" TEXT NOT NULL DEFAULT '',
    "institutionId" TEXT,
    "requestedScope" TEXT,
    "requestedAt" DATETIME,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "PersonalQuestion_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "PersonalQuestion_institutionId_fkey" FOREIGN KEY ("institutionId") REFERENCES "Institution" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);
CREATE INDEX "PersonalQuestion_userId_updatedAt_idx" ON "PersonalQuestion"("userId", "updatedAt");
CREATE INDEX "PersonalQuestion_institutionId_requestedAt_idx" ON "PersonalQuestion"("institutionId", "requestedAt");

ALTER TABLE "QuestionItem" ADD COLUMN "personalQuestionId" TEXT REFERENCES "PersonalQuestion"("id") ON DELETE SET NULL ON UPDATE CASCADE;
CREATE UNIQUE INDEX "QuestionItem_personalQuestionId_key" ON "QuestionItem"("personalQuestionId");

CREATE TABLE "QuestionPublication" (
    "questionId" TEXT NOT NULL PRIMARY KEY,
    "ownerId" TEXT NOT NULL,
    "subject" TEXT NOT NULL,
    "grade" TEXT NOT NULL DEFAULT '',
    "type" TEXT NOT NULL,
    "content" TEXT NOT NULL,
    "imageKey" TEXT NOT NULL DEFAULT '',
    "publishedAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "QuestionPublication_questionId_fkey" FOREIGN KEY ("questionId") REFERENCES "QuestionItem" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE INDEX "QuestionPublication_publishedAt_idx" ON "QuestionPublication"("publishedAt");
