CREATE TABLE "QuestionEmbedding" (
    "questionId" TEXT NOT NULL PRIMARY KEY,
    "version" TEXT NOT NULL,
    "contentHash" TEXT NOT NULL,
    "vector" BLOB NOT NULL,
    CONSTRAINT "QuestionEmbedding_questionId_fkey" FOREIGN KEY ("questionId") REFERENCES "QuestionItem" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);
