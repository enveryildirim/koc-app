-- AlterTable
ALTER TABLE "User" ADD COLUMN "passwordUnitId" TEXT;
ALTER TABLE "User" ADD COLUMN "passwordLinkHash" TEXT;
ALTER TABLE "User" ADD COLUMN "passwordLinkExpiresAt" DATETIME;

-- CreateIndex
CREATE UNIQUE INDEX "User_passwordLinkHash_key" ON "User"("passwordLinkHash");

-- AlterTable
ALTER TABLE "QuestionItem" ADD COLUMN "agentFilled" TEXT NOT NULL DEFAULT '';

-- Var olan hesaplar: şifreyi belirleyen birim, son kullanılan davetten; davet yenilendiyse şifreyi yöneten üyelikten
UPDATE "User" SET "passwordUnitId" = COALESCE(
  (SELECT i."institutionId" FROM "Invite" i WHERE i."userId" = "User"."id" AND i."usedAt" IS NOT NULL ORDER BY i."usedAt" DESC LIMIT 1),
  (SELECT m."institutionId" FROM "InstitutionMembership" m WHERE m."userId" = "User"."id" AND m."managesPassword" = 1 LIMIT 1)
) WHERE "passwordHash" <> '';

-- Onay bekleyen sorularda neyi yapay zekânın doldurduğu kesin bilinmiyor: cevabı "agent" olan ve çözümü olan işaretlenir (onayla kalkar)
UPDATE "QuestionItem" SET "agentFilled" = TRIM(
  (CASE WHEN "answerBy" = 'agent' AND "answer" <> '' THEN 'answer' ELSE '' END) || ' ' ||
  (CASE WHEN "explanation" <> '' THEN 'explanation' ELSE '' END)
) WHERE "needsReview" = 1 AND "aiBy" <> '';
