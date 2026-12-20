-- AÖL girişinin kullanıcı adı T.C. değil AÖL okul numarası. Önceki kayıtlar T.C. taşıdığı için taşınmaz, silinir
-- (özellik henüz yayında değil; bilgiler okul numarasıyla yeniden girilir).
DROP TABLE "StudentAolLogin";

CREATE TABLE "StudentAolLogin" (
    "studentId" TEXT NOT NULL PRIMARY KEY,
    "schoolNo" TEXT NOT NULL,
    "passwordSealed" TEXT NOT NULL,
    "updatedAt" DATETIME NOT NULL,
    "lastSyncAt" DATETIME,
    "lastSyncError" TEXT NOT NULL DEFAULT '',
    "lastAolName" TEXT NOT NULL DEFAULT '',
    CONSTRAINT "StudentAolLogin_studentId_fkey" FOREIGN KEY ("studentId") REFERENCES "Student" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);
