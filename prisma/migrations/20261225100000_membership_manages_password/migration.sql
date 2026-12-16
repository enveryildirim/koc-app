-- Birimin, mesul hesabının şifresini yönetip yönetmediği (davet yenileme / şifre sıfırlama izni)
ALTER TABLE "InstitutionMembership" ADD COLUMN "managesPassword" BOOLEAN NOT NULL DEFAULT false;

-- Var olan mesul hesapları: bu birim hesaba davet vermişse (şifre bu birimde belirlendi ya da belirlenecek) birim yönetir
UPDATE "InstitutionMembership" SET "managesPassword" = true
WHERE "role" = 'MENTOR'
  AND EXISTS (
    SELECT 1 FROM "Invite"
    WHERE "Invite"."userId" = "InstitutionMembership"."userId"
      AND "Invite"."institutionId" = "InstitutionMembership"."institutionId"
  );
