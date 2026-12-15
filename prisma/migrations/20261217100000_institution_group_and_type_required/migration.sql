-- Kurum türleri geçişinin kapanışı: her birimin bir kurumu (groupId) ve türü (type) olur.
--
-- Yayında bu durum açılışta, migration başlamadan yakalanır (scripts/check-institution-types.mjs). Aşağıdaki koruma
-- elle çalıştırılan `prisma migrate deploy` içindir: kurumu ya da türü boş birim kaldıysa migration hiçbir şeyi
-- değiştirmeden şu hatayla durur:
--   CHECK constraint failed: turu_ya_da_kurumu_olmayan_birim_var
-- Birimler düzeltildikten sonra migration "rolled back" işaretlenip yeniden uygulanır (DEPLOY.md, bölüm 11).
CREATE TEMP TABLE "_birim_turu_kontrolu" (
    "eksik" INTEGER NOT NULL,
    CONSTRAINT "turu_ya_da_kurumu_olmayan_birim_var" CHECK ("eksik" = 0)
);
INSERT INTO "_birim_turu_kontrolu" ("eksik")
SELECT COUNT(*) FROM "Institution" WHERE "groupId" IS NULL OR "type" IS NULL OR "type" NOT IN ('MIDDLE_SCHOOL', 'HIGH_SCHOOL', 'OPEN_HIGH_SCHOOL', 'INTERNAL_COURSES');
DROP TABLE "_birim_turu_kontrolu";

-- RedefineTables
PRAGMA defer_foreign_keys=ON;
PRAGMA foreign_keys=OFF;
CREATE TABLE "new_Institution" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "name" TEXT NOT NULL,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "groupId" TEXT NOT NULL,
    "type" TEXT NOT NULL,
    "features" TEXT NOT NULL DEFAULT '{}',
    CONSTRAINT "Institution_groupId_fkey" FOREIGN KEY ("groupId") REFERENCES "InstitutionGroup" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);
INSERT INTO "new_Institution" ("createdAt", "features", "groupId", "id", "name", "type")
SELECT "createdAt", "features", "groupId", "id", "name", "type" FROM "Institution";
DROP TABLE "Institution";
ALTER TABLE "new_Institution" RENAME TO "Institution";
CREATE INDEX "Institution_groupId_idx" ON "Institution"("groupId");
PRAGMA foreign_keys=ON;
PRAGMA defer_foreign_keys=OFF;
