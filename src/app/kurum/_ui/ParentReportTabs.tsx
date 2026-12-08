import { Tabs } from "@/shared/ui/kurum";

export default function ParentReportTabs({ active, classId }: { active: "report-card" | "weekly"; classId?: string }) {
  const query = classId ? `?${new URLSearchParams({ class: classId })}` : "";

  return <Tabs active={active} tabs={[
    { key: "report-card", label: "Veli karnesi", href: `/kurum/veli-karnesi${query}` },
    { key: "weekly", label: "Haftalık veli raporu", href: `/kurum/veli-bulteni${query}` },
  ]} />;
}
