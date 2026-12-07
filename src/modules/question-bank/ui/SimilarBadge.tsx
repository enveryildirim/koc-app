import { SIMILAR_KINDS } from "../index";

/** Kart rozeti: havuzda aynısı (önce) ya da benzeri var; tıklanınca ayrıntı paneli açılır. */
export default function SimilarBadge({ s, onOpen }: { s?: { same: number; sibling: number }; onOpen: () => void }) {
  if (!s || (!s.same && !s.sibling)) return null;
  const same = s.same > 0;
  return (
    <button
      type="button"
      onClick={onOpen}
      className={`badge shrink-0 ${same ? "bg-amber-100 text-amber-900 hover:bg-amber-200" : "bg-mist text-graphite hover:bg-rule"}`}
      title={same ? `Olası tekrar. ${SIMILAR_KINDS.same.hint}` : SIMILAR_KINDS.sibling.hint}
    >
      {same ? "Aynısı var" : `Benzeri var${s.sibling > 1 ? ` (${s.sibling})` : ""}`}
    </button>
  );
}
