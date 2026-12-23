-- Yalnızca ekleme: var olan ödevler değişmez (tablo yeniden kurulmaz)
-- AlterTable
ALTER TABLE "Homework" ADD COLUMN "seriesId" TEXT;
ALTER TABLE "Homework" ADD COLUMN "round" INTEGER NOT NULL DEFAULT 1;

-- CreateTable
CREATE TABLE "HomeworkItem" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "homeworkId" TEXT NOT NULL,
    "text" TEXT NOT NULL,
    "order" INTEGER NOT NULL,
    CONSTRAINT "HomeworkItem_homeworkId_fkey" FOREIGN KEY ("homeworkId") REFERENCES "Homework" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "HomeworkItemCheck" (
    "itemId" TEXT NOT NULL,
    "studentId" TEXT NOT NULL,
    "doneAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,

    PRIMARY KEY ("itemId", "studentId"),
    CONSTRAINT "HomeworkItemCheck_itemId_fkey" FOREIGN KEY ("itemId") REFERENCES "HomeworkItem" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "HomeworkItemCheck_studentId_fkey" FOREIGN KEY ("studentId") REFERENCES "Student" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateIndex
CREATE INDEX "Homework_seriesId_idx" ON "Homework"("seriesId");

-- CreateIndex
CREATE INDEX "HomeworkItem_homeworkId_idx" ON "HomeworkItem"("homeworkId");

-- CreateIndex
CREATE INDEX "HomeworkItemCheck_studentId_idx" ON "HomeworkItemCheck"("studentId");

