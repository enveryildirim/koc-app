-- Sık sorgulanan yabancı anahtar ve tarih sütunları için indeksler (SQLite yabancı anahtarı kendiliğinden indekslemez)
CREATE INDEX "LessonSession_ownerId_date_idx" ON "LessonSession"("ownerId", "date");
CREATE INDEX "LessonSession_classroomId_idx" ON "LessonSession"("classroomId");
CREATE INDEX "LessonSession_teacherId_idx" ON "LessonSession"("teacherId");
CREATE INDEX "Attendance_studentId_idx" ON "Attendance"("studentId");
CREATE INDEX "ExamResult_studentId_idx" ON "ExamResult"("studentId");
CREATE INDEX "HomeworkStatus_studentId_idx" ON "HomeworkStatus"("studentId");
CREATE INDEX "Exam_ownerId_date_idx" ON "Exam"("ownerId", "date");
CREATE INDEX "Homework_ownerId_dueDate_idx" ON "Homework"("ownerId", "dueDate");
CREATE INDEX "Homework_classroomId_idx" ON "Homework"("classroomId");
CREATE INDEX "ScheduleSlot_ownerId_dayOfWeek_idx" ON "ScheduleSlot"("ownerId", "dayOfWeek");
CREATE INDEX "ScheduleSlot_classroomId_idx" ON "ScheduleSlot"("classroomId");
CREATE INDEX "ScheduleSlot_teacherId_idx" ON "ScheduleSlot"("teacherId");
CREATE INDEX "Student_classroomId_idx" ON "Student"("classroomId");
CREATE INDEX "Teacher_ownerId_idx" ON "Teacher"("ownerId");
