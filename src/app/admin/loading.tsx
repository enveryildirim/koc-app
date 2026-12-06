import { PageSkeleton } from "@/shared/ui/kurum";

/** Bu bölümde sayfa değişirken (sunucu yeni sayfayı hazırlarken) gösterilir. */
export default function Loading() {
  return (
    <div className="mx-auto max-w-6xl px-4 py-6 sm:px-6">
      <PageSkeleton />
    </div>
  );
}
