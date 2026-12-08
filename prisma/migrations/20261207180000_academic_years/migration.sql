CREATE TABLE "AcademicYear" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "ownerId" TEXT NOT NULL,
    "year" INTEGER NOT NULL,
    "startsOn" TEXT NOT NULL,
    "endsOn" TEXT NOT NULL,
    "active" BOOLEAN NOT NULL DEFAULT false,
    CONSTRAINT "AcademicYear_ownerId_fkey" FOREIGN KEY ("ownerId") REFERENCES "Institution" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE UNIQUE INDEX "AcademicYear_ownerId_year_key" ON "AcademicYear"("ownerId", "year");
CREATE UNIQUE INDEX "AcademicYear_active_owner_key" ON "AcademicYear"("ownerId") WHERE "active" = true;

ALTER TABLE "Classroom" ADD COLUMN "academicYearId" TEXT REFERENCES "AcademicYear"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
DROP INDEX "Classroom_ownerId_name_key";
CREATE UNIQUE INDEX "Classroom_ownerId_academicYearId_name_key" ON "Classroom"("ownerId", "academicYearId", "name");
CREATE UNIQUE INDEX "Classroom_legacy_owner_name_key" ON "Classroom"("ownerId", "name") WHERE "academicYearId" IS NULL;
CREATE INDEX "Classroom_academicYearId_idx" ON "Classroom"("academicYearId");

CREATE TABLE "StudentPlacement" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "studentId" TEXT NOT NULL,
    "classroomId" TEXT NOT NULL,
    "kind" TEXT NOT NULL CHECK ("kind" IN ('MAIN', 'EXTRA')),
    "startsOn" TEXT NOT NULL,
    "endsOn" TEXT CHECK ("endsOn" IS NULL OR "endsOn" > "startsOn"),
    CONSTRAINT "StudentPlacement_studentId_fkey" FOREIGN KEY ("studentId") REFERENCES "Student" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "StudentPlacement_classroomId_fkey" FOREIGN KEY ("classroomId") REFERENCES "Classroom" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

CREATE UNIQUE INDEX "StudentPlacement_studentId_classroomId_kind_startsOn_key" ON "StudentPlacement"("studentId", "classroomId", "kind", "startsOn");
CREATE INDEX "StudentPlacement_studentId_kind_startsOn_idx" ON "StudentPlacement"("studentId", "kind", "startsOn");
CREATE INDEX "StudentPlacement_classroomId_kind_idx" ON "StudentPlacement"("classroomId", "kind");

-- Eski sınıfların güncel yerleşimi belli, geçmiş tarihlerdeki üyelikleri belli değil.
WITH current_year AS (
    SELECT CAST(strftime('%Y', 'now', '+3 hours') AS INTEGER) -
           CASE WHEN strftime('%m', 'now', '+3 hours') < '09' THEN 1 ELSE 0 END AS y
)
INSERT INTO "AcademicYear" ("id", "ownerId", "year", "startsOn", "endsOn", "active")
SELECT 'ay_' || i."id", i."id", y, printf('%04d-09-01', y), printf('%04d-08-31', y + 1), true
FROM "Institution" i CROSS JOIN current_year
WHERE EXISTS (SELECT 1 FROM "Classroom" c WHERE c."ownerId" = i."id" AND c."archivedAt" IS NULL);

UPDATE "Classroom"
SET "academicYearId" = (SELECT "id" FROM "AcademicYear" y WHERE y."ownerId" = "Classroom"."ownerId" AND y."active" = true)
WHERE "archivedAt" IS NULL;

INSERT INTO "StudentPlacement" ("id", "studentId", "classroomId", "kind", "startsOn")
SELECT 'main_' || s."id", s."id", c."id", 'MAIN', date('now', '+3 hours')
FROM "Student" s JOIN "Classroom" c ON c."id" = s."classroomId" AND c."ownerId" = s."ownerId"
WHERE c."academicYearId" IS NOT NULL;

INSERT INTO "StudentPlacement" ("id", "studentId", "classroomId", "kind", "startsOn")
SELECT 'extra_' || m."id", m."studentId", c."id", 'EXTRA', date('now', '+3 hours')
FROM "ClassMember" m JOIN "Classroom" c ON c."id" = m."classroomId" AND c."ownerId" = m."ownerId"
WHERE c."academicYearId" IS NOT NULL;

CREATE TABLE "AcademicYearExclusion" (
    "academicYearId" TEXT NOT NULL,
    "studentId" TEXT NOT NULL,
    PRIMARY KEY ("academicYearId", "studentId"),
    CONSTRAINT "AcademicYearExclusion_academicYearId_fkey" FOREIGN KEY ("academicYearId") REFERENCES "AcademicYear" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "AcademicYearExclusion_studentId_fkey" FOREIGN KEY ("studentId") REFERENCES "Student" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);
