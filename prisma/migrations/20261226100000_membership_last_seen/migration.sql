-- Hesabın birimde en son görüldüğü an (yönetim > Kullanım)
ALTER TABLE "InstitutionMembership" ADD COLUMN "lastSeenAt" DATETIME;
