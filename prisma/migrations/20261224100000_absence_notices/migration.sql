-- CreateTable
CREATE TABLE "AbsenceNotice" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "ownerId" TEXT NOT NULL,
    "studentId" TEXT NOT NULL,
    "date" TEXT NOT NULL,
    "channel" TEXT NOT NULL DEFAULT '',
    "message" TEXT NOT NULL DEFAULT '',
    "sentAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "AbsenceNotice_studentId_fkey" FOREIGN KEY ("studentId") REFERENCES "Student" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateIndex
CREATE INDEX "AbsenceNotice_ownerId_date_idx" ON "AbsenceNotice"("ownerId", "date");

-- CreateIndex
CREATE UNIQUE INDEX "AbsenceNotice_studentId_date_key" ON "AbsenceNotice"("studentId", "date");

