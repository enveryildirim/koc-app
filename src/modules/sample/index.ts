/**
 * sample — örnek kurum: platform yöneticisinin demo, tanıtım videosu ve deneme için açtığı sahte verili kurum.
 * İstemci + sunucu güvenli tanımlar.
 */

export const SAMPLE_DEFAULT_NAME = "Örnek Kurum";

export type SampleInstitutionRow = { id: string; name: string; createdAt: string; refreshedAt: string };
