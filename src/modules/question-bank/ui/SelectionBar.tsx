/** Izgaranın üst satırı: seçim yokken tümünü seç (+ onay görünümünde listedekilerin tümü); seçim varken yapışkan seçim çubuğu. */
export default function SelectionBar({
  count,
  allSelected,
  busy,
  archive,
  review,
  reviewAll,
  resultCount,
  onToggleAll,
  onApprove,
  onEdit,
  onArchive,
  onRemove,
  onClear,
  onAllInList,
  onPickDuplicates,
}: {
  count: number;
  allSelected: boolean;
  busy: boolean;
  archive: boolean;
  review: boolean;
  reviewAll?: { ids: string[]; group: string | null };
  resultCount: number;
  onToggleAll: () => void;
  onApprove: () => void;
  onEdit: () => void;
  onArchive: () => void;
  onRemove: () => void;
  onClear: () => void;
  onAllInList: (action: "approve" | "delete") => void;
  /** Tekrar süzgecinde: her gruptan kalacak soru dışındakileri seç */
  onPickDuplicates?: () => void;
}) {
  return (
    <div className={`mb-2 flex flex-wrap items-center gap-2 text-[13px] ${count > 0 ? "card sticky top-14 z-20 px-2.5 py-2 lg:top-2" : ""}`}>
      <label className="flex items-center gap-1.5">
        <input type="checkbox" checked={allSelected} onChange={() => onToggleAll()} />
        {count > 0 ? <b className="font-semibold">{count} soru seçili</b> : "Bu sayfadakilerin tümünü seç"}
      </label>
      {onPickDuplicates && (
        <button
          type="button"
          className="btn-secondary py-1"
          disabled={busy}
          onClick={() => onPickDuplicates()}
          title="Her tekrar grubunda bir soru kalır (kullanılmış olan, yoksa en eski); diğerleri seçilir. Sonra arşive kaldırın ya da silin."
        >
          Tekrarları seç
        </button>
      )}
      {count > 0 ? (
        <>
          {review && (
            <button type="button" className="btn-primary py-1" disabled={busy} onClick={() => onApprove()} title="Seçili sorular havuza ve sınav kurma ekranına geçer">
              Seçilenleri onayla
            </button>
          )}
          <button type="button" className="btn-secondary py-1" disabled={busy} onClick={() => onEdit()} title="Ders, düzey, konu, zorluk, bilişsel düzey ya da doğru cevabı seçili sorularda birlikte değiştirin">
            Bilgilerini değiştir…
          </button>
          <button type="button" className="btn-secondary py-1" disabled={busy} onClick={() => onArchive()}>{archive ? "Arşivden çıkar" : "Arşive kaldır"}</button>
          <button type="button" className="btn-danger py-1" disabled={busy} onClick={onRemove}>Sil</button>
          <button type="button" className="ml-auto px-1 text-lead hover:text-graphite" onClick={() => onClear()}>Seçimi kaldır ✕</button>
        </>
      ) : (
        review &&
        reviewAll &&
        reviewAll.ids.length > 0 && (
          <span className="flex flex-wrap items-center gap-2">
            <button type="button" className={reviewAll.group === "temiz" ? "btn-primary py-1" : "btn-secondary py-1"} disabled={busy} onClick={() => onAllInList("approve")}>
              Listedeki {reviewAll.ids.length} sorunun tümünü onayla
            </button>
            {reviewAll.group === "tekrar" && (
              <button type="button" className="btn-danger py-1" disabled={busy} onClick={() => onAllInList("delete")}>Listedeki {reviewAll.ids.length} soruyu sil</button>
            )}
          </span>
        )
      )}
      {count === 0 && <span className="num ml-auto text-lead">{resultCount.toLocaleString("tr-TR")} soru</span>}
    </div>
  );
}
