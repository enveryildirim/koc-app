/** Yıl veya tür değişince artık geçerli olmayan seçimler sessizce kaybolmasın: neyin kaldırıldığı söylenir. */
export default function DroppedFilters({ items }: { items: string[] }) {
  if (!items.length) return null;
  return (
    <p role="status" className="no-print rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-900 ring-1 ring-amber-200">
      Seçilen yılda bulunmadığı için kaldırıldı: {items.join(", ")}.
    </p>
  );
}
