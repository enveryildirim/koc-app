import { useEffect, useState } from "react";
import Link from "next/link";
import { send as request } from "@/shared/ui/request";
import { SIMILAR_KINDS, type SimilarKind } from "../index";
import QuestionView from "./QuestionView";
import { API } from "./gridShared";

type SimilarRow = {
  id: string;
  kind: SimilarKind;
  cut: boolean;
  stem: string;
  options?: string[];
  answer: string;
  type: string;
  topic: string;
  grade: string;
  hasImage: boolean;
  pending: boolean;
  archived: boolean;
};

/** Ayrıntı panelinde benzer sorular (açılınca yüklenir). */
export default function SimilarList({ id }: { id: string }) {
  const [rows, setRows] = useState<SimilarRow[] | null>(null);
  const [err, setErr] = useState(false);
  useEffect(() => {
    let live = true;
    request<{ similar?: SimilarRow[] }>(`${API}/${id}/similar`, "GET").then((r) => {
      if (!live) return;
      if (r.ok) setRows(r.data.similar ?? []);
      else setErr(true);
    });
    return () => {
      live = false;
    };
  }, [id]);
  if (err) return <p className="text-xs text-red-700">Benzer sorular yüklenemedi.</p>;
  if (!rows) return <p className="text-xs text-lead">Benzer sorular aranıyor…</p>;
  if (!rows.length) return null;
  return (
    <div className="space-y-2">
      <h3 className="text-[13px] font-semibold">Benzer sorular</h3>
      <ul className="space-y-2">
        {rows.map((r) => (
          <li key={r.id} className="rounded-md ring-1 ring-rule">
            <div className="flex items-center gap-2 border-b border-rule/60 px-2.5 py-1 text-xs text-lead">
              <span className={`badge shrink-0 ${r.kind === "same" ? "bg-amber-100 text-amber-900" : "bg-mist text-graphite"}`} title={SIMILAR_KINDS[r.kind].hint}>{SIMILAR_KINDS[r.kind].label}</span>
              {r.pending && <span>onay bekliyor</span>}
              {r.archived && <span>arşivde</span>}
              <span className="ml-auto truncate">{[r.topic, r.grade ? (/^\d+$/.test(r.grade) ? `${r.grade}. sınıf` : r.grade) : ""].filter(Boolean).join(" · ")}</span>
              {!r.cut && <Link href={`/kurum/soru-havuzu/yaz?id=${r.id}`} className="shrink-0 font-semibold text-graphite hover:underline">Düzenle</Link>}
            </div>
            <div className="max-h-48 overflow-hidden bg-surface p-2.5 text-graphite">
              {r.cut ? (
                // eslint-disable-next-line @next/next/no-img-element -- kimlik doğrulamalı görsel
                <img src={`${API}/${r.id}/image`} alt="" loading="lazy" className="max-h-44 w-auto bg-white object-contain" />
              ) : (
                <QuestionView type={r.type} content={{ stem: r.stem, options: r.options }} imageSrc={r.hasImage ? `${API}/${r.id}/image` : null} answer={r.answer} compact />
              )}
            </div>
          </li>
        ))}
      </ul>
      <p className="text-xs text-lead">Aynı soru: olası tekrar, birini silin ya da arşive kaldırın. Benzer soru: aynı kalıp, başka sayılar; aynı denemede birlikte kullanmayın.</p>
    </div>
  );
}
