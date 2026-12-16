import { INSTITUTION_TYPE_LABELS, type InstitutionType } from "@/modules/identity";
import { requireAdmin } from "@/modules/identity/server";
import { USAGE_DAYS, platformUsage, type UnitUsage, type UsageCounts } from "@/modules/reporting/server";
import { APP_TIME_ZONE } from "@/shared/date";
import { Empty, PageHeader, td, th } from "@/shared/ui/kurum";
import AdminTabs from "../AdminTabs";

export const dynamic = "force-dynamic";

const COLUMNS: { key: keyof UsageCounts; label: string; hint: string }[] = [
  { key: "attendance", label: "Yoklama", hint: "Yoklaması alınan ders" },
  { key: "homework", label: "Ödev", hint: "Verilen ödev" },
  { key: "exams", label: "Deneme", hint: "Oluşturulan deneme" },
  { key: "assessments", label: "Not", hint: "Girilen yazılı / sözlü değerlendirme" },
  { key: "questions", label: "Soru", hint: "Havuza eklenen soru" },
  { key: "events", label: "Takvim", hint: "Takvime eklenen etkinlik" },
];

/** "3 gün önce" gibi; bir günden yakınsa saat, hiç girilmediyse "—". */
function seen(at: Date | null, now: number) {
  if (!at) return "—";
  const hours = Math.floor((now - at.getTime()) / 3_600_000);
  if (hours < 1) return "son 1 saatte";
  if (hours < 24) return `${hours} saat önce`;
  const days = Math.floor(hours / 24);
  return days < 60 ? `${days} gün önce` : at.toLocaleDateString("tr-TR", { timeZone: APP_TIME_ZONE });
}

function Row({ u, now }: { u: UnitUsage; now: number }) {
  const idle = COLUMNS.every((c) => !u.recent[c.key]);
  return (
    <tr className="border-b border-rule/60 align-top">
      <td className={td}>
        <div className="font-medium text-graphite">{u.name}{u.sample && <span className="ml-1.5 text-xs font-normal text-lead">örnek</span>}</div>
        <div className="text-xs text-lead">{u.group} · {INSTITUTION_TYPE_LABELS[u.type as InstitutionType] ?? u.type}</div>
      </td>
      <td className={`${td} whitespace-nowrap`}>
        <div>{seen(u.lastSeenAt, now)}</div>
        <div className="text-xs text-lead">{u.activePeople} kişi girdi</div>
      </td>
      <td className={`${td} num text-right whitespace-nowrap`}>{u.students} / {u.staff}</td>
      {COLUMNS.map((c) => (
        <td key={c.key} className={`${td} num text-right ${u.recent[c.key] ? "" : "text-lead/60"}`}>{u.recent[c.key] || "·"}</td>
      ))}
      <td className={`${td} text-xs text-lead`}>{idle ? "Son 30 günde kayıt yok" : ""}</td>
    </tr>
  );
}

export default async function AdminUsagePage() {
  await requireAdmin();
  const units = await platformUsage();
  const now = Date.now();
  return (
    <div className="mx-auto max-w-6xl px-4 py-6 sm:px-6">
      <AdminTabs active="usage" />
      <PageHeader
        title="Kullanım"
        sub={`Birimlerin son ${USAGE_DAYS} günde ne kadar kullandığı. Kişisel veri değil, kayıt sayıları ve son giriş gösterilir. Hiç dolmayan sütun, görüşmede sorulacak ekrandır.`}
      />
      {units.length ? (
        <div className="overflow-x-auto rounded-lg ring-1 ring-rule">
          <table className="w-full text-sm">
            <thead className="bg-mist">
              <tr>
                <th className={th}>Birim</th>
                <th className={th}>Son giriş</th>
                <th className={`${th} text-right`} title="Öğrenci / personel">Öğr. / pers.</th>
                {COLUMNS.map((c) => <th key={c.key} className={`${th} text-right`} title={c.hint}>{c.label}</th>)}
                <th className={th}><span className="sr-only">Durum</span></th>
              </tr>
            </thead>
            <tbody>{units.map((u) => <Row key={u.id} u={u} now={now} />)}</tbody>
          </table>
        </div>
      ) : <Empty>Henüz birim yok.</Empty>}
      <p className="mt-2 text-xs text-lead">
        Son giriş: hesapla ya da personel linkiyle birime en son girilen an (saatte bir güncellenir). Sütunlar son {USAGE_DAYS} günde eklenen kayıtlardır.
      </p>
    </div>
  );
}
