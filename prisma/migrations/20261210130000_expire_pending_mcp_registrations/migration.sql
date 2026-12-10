ALTER TABLE "McpOAuthClient" ADD COLUMN "registrationExpiresAt" DATETIME;

CREATE INDEX "McpOAuthClient_registrationExpiresAt_idx" ON "McpOAuthClient"("registrationExpiresAt");
