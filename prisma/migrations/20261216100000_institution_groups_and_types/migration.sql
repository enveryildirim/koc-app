-- Kurum (InstitutionGroup) > birim (Institution) yapısı ve birim türü.
-- Bugünkü kayıtlar kurumsuz ve türsüz ("atanmamış") kalır; davranışları değişmez.
-- Dönem denemesi ayarı (periodExamPreparation) yetenek ayarına taşınır: features.periodCourses.

-- CreateTable
CREATE TABLE "InstitutionGroup" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "name" TEXT NOT NULL,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- RedefineTables
PRAGMA defer_foreign_keys=ON;
PRAGMA foreign_keys=OFF;
CREATE TABLE "new_Institution" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "name" TEXT NOT NULL,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "groupId" TEXT,
    "type" TEXT,
    "features" TEXT NOT NULL DEFAULT '{}',
    CONSTRAINT "Institution_groupId_fkey" FOREIGN KEY ("groupId") REFERENCES "InstitutionGroup" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);
INSERT INTO "new_Institution" ("createdAt", "id", "name", "features")
SELECT "createdAt", "id", "name", CASE WHEN "periodExamPreparation" THEN '{"periodCourses":true}' ELSE '{}' END FROM "Institution";
DROP TABLE "Institution";
ALTER TABLE "new_Institution" RENAME TO "Institution";
CREATE INDEX "Institution_groupId_idx" ON "Institution"("groupId");
PRAGMA foreign_keys=ON;
PRAGMA defer_foreign_keys=OFF;
