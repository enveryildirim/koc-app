-- Girişsiz bağlantı anahtarlarının eski düz metin sütunları kalkar; anahtarlar v0.13.0'dan beri özet + şifreli kopya olarak
-- saklanıyor (20261227100000_link_token_seal_mcp_scope) ve eski kayıtlar sunucu açılışında taşındı.
--
-- Taşınmamış anahtar kaldıysa bağlantı ve basılı QR'lar kaybolmasın diye migration hiçbir şeyi değiştirmeden durur:
--   CHECK constraint failed: tasinmamis_duz_metin_anahtar_var
-- Yayında bu durum açılışta, migration başlamadan yakalanır (scripts/check-plain-link-tokens.mjs; DEPLOY.md, bölüm 12).
CREATE TEMP TABLE "_duz_metin_anahtar_kontrolu" (
    "kalan" INTEGER NOT NULL,
    CONSTRAINT "tasinmamis_duz_metin_anahtar_var" CHECK ("kalan" = 0)
);
INSERT INTO "_duz_metin_anahtar_kontrolu" ("kalan")
SELECT (SELECT COUNT(*) FROM "AccessLink" WHERE "token" IS NOT NULL)
     + (SELECT COUNT(*) FROM "Student" WHERE "parentToken" IS NOT NULL)
     + (SELECT COUNT(*) FROM "Exam" WHERE "solutionToken" IS NOT NULL)
     + (SELECT COUNT(*) FROM "ExamResult" WHERE "solutionToken" IS NOT NULL);
DROP TABLE "_duz_metin_anahtar_kontrolu";

DROP INDEX "AccessLink_token_key";
ALTER TABLE "AccessLink" DROP COLUMN "token";
DROP INDEX "Student_parentToken_key";
ALTER TABLE "Student" DROP COLUMN "parentToken";
DROP INDEX "Exam_solutionToken_key";
ALTER TABLE "Exam" DROP COLUMN "solutionToken";
DROP INDEX "ExamResult_solutionToken_key";
ALTER TABLE "ExamResult" DROP COLUMN "solutionToken";

-- Kullanılmış izin kodunun özeti: kod yeniden sunulursa o kodla açılmış yapay zekâ bağlantısı kapatılır.
ALTER TABLE "McpOAuthGrant" ADD COLUMN "usedCodeHash" TEXT;
CREATE UNIQUE INDEX "McpOAuthGrant_usedCodeHash_key" ON "McpOAuthGrant"("usedCodeHash");

-- Yöneticilikten çıkarılmış hesapların pasif kalmış bağlantıları: kişi yeniden yönetici olursa kendiliğinden canlanmasın.
DELETE FROM "McpOAuthGrant" WHERE NOT EXISTS (
    SELECT 1 FROM "InstitutionMembership" m
    WHERE m."userId" = "McpOAuthGrant"."userId" AND m."institutionId" = "McpOAuthGrant"."ownerId" AND m."role" = 'OWNER'
);
