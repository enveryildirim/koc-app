// Açılışta migration'lardan önce çalışır (docker-entrypoint.sh). Eski düz metin bağlantı anahtarı sütunları
// 20270103100000_drop_plain_link_tokens ile kalkar. Şifreli kopyaya taşınmamış anahtar kaldıysa sayısını yazar ve 1 ile
// çıkar: migration başlamaz, veritabanı değişmez, önceki sürüme dönülebilir (DEPLOY.md, bölüm 12).
// Boş veritabanında ve sütunlar kalkmışsa sessizce geçer.
import { PrismaClient } from "@prisma/client";

const COLUMNS = [["AccessLink", "token"], ["Student", "parentToken"], ["Exam", "solutionToken"], ["ExamResult", "solutionToken"]];

const db = new PrismaClient();
try {
  const left = [];
  for (const [table, column] of COLUMNS) {
    const columns = await db.$queryRawUnsafe(`SELECT name FROM pragma_table_info('${table}')`);
    if (!columns.some((c) => c.name === column)) continue;
    const [{ n }] = await db.$queryRawUnsafe(`SELECT COUNT(*) AS n FROM "${table}" WHERE "${column}" IS NOT NULL`);
    if (Number(n)) left.push(`- ${table}.${column}: ${n}`);
  }
  if (left.length) {
    console.error("Şifreli saklamaya taşınmamış bağlantı anahtarı var; migration başlatılmadı, veritabanı değişmedi.");
    for (const line of left) console.error(line);
    console.error("Önce v0.28.2'yi bir kez açın (anahtarları açılışta taşır), sonra bu sürümü yeniden dağıtın (DEPLOY.md, bölüm 12).");
    process.exitCode = 1;
  }
} finally {
  await db.$disconnect();
}
