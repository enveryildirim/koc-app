"use client";

/** Bütün cihazlardaki oturumları kapatır; telefon kaybolduğunda ya da şüpheli girişte kullanılır. */
export function LogoutAllButton({ className = "" }: { className?: string }) {
  return (
    <form
      action="/api/auth/logout-all"
      method="post"
      onSubmit={(e) => {
        if (!confirm("Bu cihaz dahil bütün cihazlardaki oturumlar ve yapay zekâ bağlantıları kapanacak. Devam edilsin mi?")) e.preventDefault();
      }}
    >
      <button className={`text-xs text-lead hover:text-graphite ${className}`}>Tüm cihazlardan çık</button>
    </form>
  );
}
