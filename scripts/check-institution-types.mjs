// Açılışta migration'lardan önce çalışır (docker-entrypoint.sh). Her birimin bir kurumu ve türü olmalıdır
// (migration 20261217100000_institution_group_and_type_required). Kurumu ya da türü olmayan birim varsa adlarını
// yazar ve 1 ile çıkar: migration başlamaz, veritabanı hiç değişmez, önceki sürüme dönülebilir (DEPLOY.md, bölüm 11).
// Boş veritabanında (Institution tablosu yok) ve geçiş tamamlanmışsa sessizce geçer.
import { PrismaClient } from "@prisma/client";

const TYPES = ["MIDDLE_SCHOOL", "HIGH_SCHOOL", "OPEN_HIGH_SCHOOL", "INTERNAL_COURSES"];

const db = new PrismaClient();
try {
  const tables = await db.$queryRawUnsafe(`SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'Institution'`);
  if (tables.length) {
    const columns = await db.$queryRawUnsafe(`SELECT name FROM pragma_table_info('Institution')`);
    // Aşama 1'den (v0.3.0) önceki veritabanında tür sütunu yoktur; oradaki her birim türsüz kalacağı için önce v0.4.x'e
    // geçilip birimler bir kuruma bağlanmalıdır
    const typed = columns.some((c) => c.name === "type");
    const missing = typed
      ? await db.$queryRawUnsafe(
        `SELECT "id", "name" FROM "Institution" WHERE "groupId" IS NULL OR "type" IS NULL OR "type" NOT IN (${TYPES.map(() => "?").join(", ")}) ORDER BY "name"`,
        ...TYPES,
      )
      : await db.$queryRawUnsafe(`SELECT "id", "name" FROM "Institution" ORDER BY "name"`);
    if (missing.length) {
      console.error("Kurumu ya da türü olmayan birim var; migration başlatılmadı, veritabanı değişmedi.");
      for (const unit of missing) console.error(`- ${unit.name} (${unit.id})`);
      console.error(typed
        ? "Önceki sürüme dönün; bu birimleri /admin'de bir kuruma bağlayın ya da kaldırın (DEPLOY.md, bölüm 11)."
        : "Bu veritabanı kurum türlerinden önceki bir sürümden geliyor. Önce v0.4.x'e geçip birimleri /admin'de bir kuruma bağlayın (DEPLOY.md, bölüm 11).");
      process.exitCode = 1;
    }
  }
} finally {
  await db.$disconnect();
}
