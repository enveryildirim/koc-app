import Link from "next/link";
import { classroomsOf } from "@/modules/enrollment/server";
import { accessLinksOf, getUser, isAccountOwner, requireOwner } from "@/modules/identity/server";
import ArchiveList from "@/shared/ui/ArchiveList";
import { listCourses, listTeachers } from "@/modules/schedule/server";
import { PageHeader, Tabs } from "@/shared/ui/kurum";
import PersonnelManager from "@/modules/schedule/ui/PersonnelManager";

export const dynamic = "force-dynamic";

type SP = Promise<{ role?: string; new?: string }>;

/**
 * Personel: kuruma girişi olan kişiler, role göre sekmelerde (KROKI.md > Roller).
 * Öğretmenler (ad + branş) · Etüt mesulleri (ad + sorumlu olduğu sınıflar, branşı yok) · Yönetici (kurum hesabı).
 * Öğrenciler ayrı sayfadadır (Öğrenciler); öğrenci ve veli girişi kişisel link / veli linkiyle.
 */
export default async function Page({ searchParams }: { searchParams: SP }) {
  const ownerId = await requireOwner();
  const { role = "teacher", new: adding } = await searchParams;
  const tab = role === "mentor" || role === "admin" ? role : "teacher";
  const accountOwner = await isAccountOwner();
  // Giriş linkleri (token) yalnızca kurum hesabına gönderilir; etüt mesulü başkasının linkiyle giremesin
  const [teachers, links, classrooms, courses, user, archived] = await Promise.all([
    listTeachers(ownerId),
    accountOwner ? accessLinksOf(ownerId) : new Map<string, never>(),
    classroomsOf(ownerId),
    listCourses(ownerId),
    getUser(),
    listTeachers(ownerId, { archived: true }),
  ]);

  const people = teachers.map((t) => {
    const l = links.get(t.id);
    return {
      id: t.id,
      name: t.name,
      branch: t.branch,
      role: t.role,
      slotCount: t.slotCount,
      link: l ? { token: l.token, lastUsedAt: l.lastUsedAt?.toISOString() ?? null } : null,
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
        sub="Öğretmenler ve etüt mesulleri; telefondan kişisel linkle girerler"
        actions={tab !== "admin" ? <Link href={`?${new URLSearchParams({ ...(tab === "mentor" ? { role: "mentor" } : {}), new: "1" })}`} scroll={false} className="btn-primary">{addLabel}</Link> : undefined}
      />
      <Tabs tabs={tabs} active={tab} />

      {tab === "admin" ? (
        <div className="max-w-2xl space-y-3">
          <div className="card px-4 py-3">
            <div className="font-semibold">{user?.name}</div>
            <div className="text-sm text-lead">{user?.email} · kurum hesabı</div>
          </div>
          <p className="text-sm text-lead">
            Yönetici kurum hesabıdır; e-posta ve şifreyle girer, her şeyi yapabilir. Etüt mesulleri de yönetim panelini aynı yetkiyle kullanır
            (varsayılan olarak kendi sınıflarını görür). Birden fazla yönetici hesabı sonraki adımda.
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
