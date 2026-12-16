import Link from "next/link";
import { classroomsOf } from "@/modules/enrollment/server";
import { INSTITUTION_TYPE_LABELS } from "@/modules/identity";
import { accessLinksOf, copySourceUnits, getUser, isAccountOwner, mentorAccountsOf, requireManager } from "@/modules/identity/server";
import CopyFromUnit from "@/shared/ui/CopyFromUnit";
import ArchiveList from "@/shared/ui/ArchiveList";
import { listCourses, listTeachers } from "@/modules/schedule/server";
import { PageHeader, Tabs } from "@/shared/ui/kurum";
import PersonnelManager from "@/modules/schedule/ui/PersonnelManager";

export const dynamic = "force-dynamic";

type SP = Promise<{ role?: string; new?: string; copy?: string }>;

/**
 * Personel: kuruma girişi olan kişiler, role göre sekmelerde (KROKI.md > Roller).
 * Öğretmenler (ad + branş, kişisel link) · Etüt mesulleri (ad + sınıfları, hesapla giriş) · Yönetici (kurum hesabı).
 * Yalnız kurum yöneticisine açık.
 * Öğrenciler ayrı sayfadadır (Öğrenciler); öğrenci ve veli girişi kişisel link / veli linkiyle.
 */
export default async function Page({ searchParams }: { searchParams: SP }) {
  const ownerId = await requireManager();
  const { role = "teacher", new: adding, copy } = await searchParams;
  const tab = role === "mentor" || role === "admin" ? role : "teacher";
  const accountOwner = await isAccountOwner();
  // Giriş linkleri (token) yalnızca kurum hesabına gönderilir; etüt mesulü başkasının linkiyle giremesin
  const [teachers, links, accounts, classrooms, courses, user, archived, copyUnits] = await Promise.all([
    listTeachers(ownerId),
    accountOwner ? accessLinksOf(ownerId) : new Map<string, never>(),
    mentorAccountsOf(ownerId),
    classroomsOf(ownerId),
    listCourses(ownerId),
    getUser(),
    listTeachers(ownerId, { archived: true }),
    copySourceUnits(ownerId),
  ]);

  const people = teachers.map((t) => {
    const l = links.get(t.id);
    return {
      id: t.id,
      name: t.name,
      branch: t.branch,
      role: t.role,
      slotCount: t.slotCount,
      link: l ? { token: l.token, lastUsedAt: l.lastUsedAt?.toISOString() ?? null, expired: l.expired } : null,
      account: accounts.get(t.id) ?? null,
      classes: classrooms.filter((c) => c.mentorId === t.id).map((c) => ({ id: c.id, name: c.name })),
      courseCount: courses.filter((c) => c.teacherId === t.id).length,
    };
  });
  const mentors = people.filter((p) => p.role === "MENTOR");
  const plain = people.filter((p) => p.role !== "MENTOR");

  const tabs = [
    { key: "teacher", label: `Öğretmenler (${plain.length})`, href: "/kurum/personel" },
    { key: "mentor", label: `Etüt mesulleri (${mentors.length})`, href: "/kurum/personel?role=mentor" },
    { key: "admin", label: "Yönetici", href: "/kurum/personel?role=admin" },
  ];
  const addLabel = tab === "mentor" ? "+ Etüt mesulü ekle" : "+ Öğretmen ekle";
  const unassigned = classrooms.filter((c) => !c.mentorId);

  return (
    <>
      <PageHeader
        title="Personel"
        sub={tab === "mentor" ? "Etüt mesulleri e-posta ve şifreyle kurum paneline girer; yönetim ekranları hariç her şeyi yapar" : "Öğretmenler telefondan kişisel linkle girer"}
        actions={tab !== "admin" ? (
          <>
            {copyUnits.length > 0 && <Link href={`?${new URLSearchParams({ ...(tab === "mentor" ? { role: "mentor" } : {}), copy: "1" })}`} scroll={false} className="btn-secondary">Başka birimden ekle</Link>}
            <Link href={`?${new URLSearchParams({ ...(tab === "mentor" ? { role: "mentor" } : {}), new: "1" })}`} scroll={false} className="btn-primary">{addLabel}</Link>
          </>
        ) : undefined}
      />
      <Tabs tabs={tabs} active={tab} />

      {tab === "admin" ? (
        <div className="max-w-2xl space-y-3">
          <div className="card px-4 py-3">
            <div className="font-semibold">{user?.name}</div>
            <div className="text-sm text-lead">{user?.email} · kurum hesabı</div>
          </div>
          <p className="text-sm text-lead">
            Yönetici kurum hesabıdır; e-posta ve şifreyle girer, her şeyi yapabilir. Etüt mesulleri de kurum panelini kullanır, ama Personel,
            Eğitim yılları, Müfredat ve kurum ayarları yalnız yöneticidedir. Birden fazla yönetici hesabı sonraki adımda.
          </p>
        </div>
      ) : (
        <>
          {tab === "mentor" && unassigned.length > 0 && classrooms.length > 0 && (
            <p className="mb-3 text-sm text-amber-700">Etüt mesulü atanmamış sınıflar: {unassigned.map((c) => c.name).join(", ")}.</p>
          )}
          <PersonnelManager
            key={tab}
            role={tab === "mentor" ? "MENTOR" : "TEACHER"}
            people={tab === "mentor" ? mentors : plain}
            classes={classrooms.map((c) => ({ id: c.id, name: c.name, mentorId: c.mentorId, mentorName: c.mentor?.name ?? null }))}
            open={adding === "1"}
            canManageLinks={accountOwner}
          />
          {copyUnits.length > 0 && (
            <CopyFromUnit
              open={copy === "1"}
              units={copyUnits.map((u) => ({ id: u.id, name: u.name, detail: INSTITUTION_TYPE_LABELS[u.type] }))}
              endpoint="/api/org/teachers/copy"
              noun="kişi"
            />
          )}
          <ArchiveList
            restoreBase="/api/org/teachers"
            note="Yoklama aldığı dersler olduğu için silinmeyen kişiler. Geri alınca giriş linki yeniden oluşturulmalı; program ve dersler yeniden atanır."
            items={archived.filter((t) => (tab === "mentor") === (t.role === "MENTOR")).map((t) => ({ id: t.id, name: t.name, detail: t.branch, archivedAt: (t.archivedAt ?? new Date()).toISOString() }))}
          />
        </>
      )}
    </>
  );
}
