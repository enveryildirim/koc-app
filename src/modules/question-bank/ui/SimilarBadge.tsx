import { SIMILAR_KINDS } from "../index";

/** Kart başlığında havuzda aynısı ya da benzeri bulunan sorunun rozeti. */
export default function SimilarBadge({ s }: { s?: { same: number; sibling: number } }) {
  if (!s || (!s.same && !s.sibling)) return null;
  const same = s.same > 0;
  return (
    <span
      className={`badge shrink-0 ${same ? "bg-amber-100 text-amber-900" : "bg-mist text-graphite"}`}
      title={same ? `Olası tekrar. ${SIMILAR_KINDS.same.hint}` : SIMILAR_KINDS.sibling.hint}
    >
      {same ? "Aynısı var" : `Benzeri var${s.sibling > 1 ? ` (${s.sibling})` : ""}`}
    </span>
  );
}
