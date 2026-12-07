-- Oturum iptali: token'daki sürüm kullanıcınınkinden küçükse oturum geçersiz
ALTER TABLE "User" ADD COLUMN "sessionVersion" INTEGER NOT NULL DEFAULT 0;
