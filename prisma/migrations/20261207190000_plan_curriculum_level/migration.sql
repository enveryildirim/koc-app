ALTER TABLE "LessonPlan" ADD COLUMN "curriculumLevelId" TEXT REFERENCES "Level"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
CREATE INDEX "LessonPlan_curriculumLevelId_idx" ON "LessonPlan"("curriculumLevelId");
