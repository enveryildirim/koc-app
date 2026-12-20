-- CreateTable
CREATE TABLE "StudentAolLogin" (
    "studentId" TEXT NOT NULL PRIMARY KEY,
    "usernameSealed" TEXT NOT NULL,
    "passwordSealed" TEXT NOT NULL,
    "usernameMasked" TEXT NOT NULL,
    "updatedAt" DATETIME NOT NULL,
    "lastSyncAt" DATETIME,
    "lastSyncError" TEXT NOT NULL DEFAULT '',
    "lastAolName" TEXT NOT NULL DEFAULT '',
    CONSTRAINT "StudentAolLogin_studentId_fkey" FOREIGN KEY ("studentId") REFERENCES "Student" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

