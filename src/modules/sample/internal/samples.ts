import { prisma } from "@/shared/db";
import { conflict, notFound } from "@/shared/errors";
import { field, parse, z } from "@/shared/validation";
import { ymd } from "@/shared/date";
import { adminOrThrow, changeMembership, createInstitution } from "@/modules/identity/server";
import { SAMPLE_DEFAULT_NAME, type SampleInstitutionRow } from "../index";
import { fillActivity, historyStart, setupSample } from "./generate";

/**
 * Örnek kurumlar (yalnızca platform yöneticisi). Oluşturma birkaç on saniye sürebilir; aynı anda ikinci bir işlem başlatılmaz.
 * Yarıda hata olursa kurum kısmi veriyle kalır ve listede görünür (hata iletisi döner).
 */
let running = false;
async function exclusive<T>(job: () => Promise<T>) {
  if (running) throw conflict("Başka bir örnek kurum işlemi sürüyor. Bitince yeniden deneyin.");
  running = true;
  try {
    return await job();
  } finally {
    running = false;
  }
}

export async function listSampleInstitutions(): Promise<SampleInstitutionRow[]> {
  await adminOrThrow();
  const rows = await prisma.sampleInstitution.findMany({ orderBy: { createdAt: "desc" }, include: { institution: { select: { name: true } } } });
  return rows.map((r) => ({ id: r.institutionId, name: r.institution.name, createdAt: r.createdAt.toISOString(), refreshedAt: r.refreshedAt.toISOString() }));
}

const CreateInput = z.object({
  name: field.optText(120).transform((n) => n || SAMPLE_DEFAULT_NAME),
  addMe: z.boolean().default(true),
});

/** Yeni örnek kurum. Girdi: { name?, addMe? } (addMe: yöneticinin hesabı kuruma "kurum yöneticisi" olarak eklenir). */
/**
 * Örnek kurum yayında kapalıdır (gerçek kurumların yanında sahte veri istenmiyor); geliştirmede ve video çekiminde açıktır.
 * Yayında gerekirse SAMPLE_INSTITUTIONS=1 ile açılır.
 */
export function samplesEnabled() {
  return process.env.NODE_ENV !== "production" || process.env.SAMPLE_INSTITUTIONS === "1";
}

function requireSamples() {
  if (!samplesEnabled()) throw notFound("Örnek kurum bu ortamda kapalı.");
}

export async function createSampleInstitution(input: unknown) {
  requireSamples();
  const admin = await adminOrThrow();
  const { name, addMe } = parse(CreateInput, input ?? {});
  return exclusive(async () => {
    const institution = await createInstitution({ name });
    await prisma.sampleInstitution.create({ data: { institutionId: institution.id } });
    if (addMe) await changeMembership(institution.id, { role: "OWNER", email: admin.email });
    const today = ymd();
    const setup = await setupSample(institution.id, today);
    const activity = await fillActivity(institution.id, historyStart(today), today);
    await prisma.sampleInstitution.update({ where: { institutionId: institution.id }, data: { refreshedAt: new Date() } });
    return { id: institution.id, name, ...setup, ...activity };
  });
}

/** "Bugüne getir": son getirmeden bu yana yoklamalar ve ödevler (en fazla son dört hafta). */
export async function refreshSampleInstitution(id: string) {
  requireSamples();
  await adminOrThrow();
  const sample = await prisma.sampleInstitution.findUnique({ where: { institutionId: id } });
  if (!sample) throw notFound("Örnek kurum bulunamadı.");
  return exclusive(async () => {
    const today = ymd();
    const last = ymd(sample.refreshedAt);
    const from = last < historyStart(today) ? historyStart(today) : last;
    const activity = await fillActivity(id, from, today);
    await prisma.sampleInstitution.update({ where: { institutionId: id }, data: { refreshedAt: new Date() } });
    return activity;
  });
}
