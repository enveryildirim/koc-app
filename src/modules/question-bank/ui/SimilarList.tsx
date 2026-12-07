import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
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
  /** Bir sınavda ya da çalışma kağıdında kullanıldı: silinmez, arşive kaldırılır */
  used: boolean;
};

/**
 * Ayrıntı panelinde benzer sorular (açılınca yüklenir). "Aynı soru" satırında o tekrar doğrudan arşive kaldırılabilir
 * ya da (hiç kullanılmadıysa) silinebilir; paneli açık olan soru kalır.
 */
export default function SimilarList({ id }: { id: string }) {
  const router = useRouter();
  const [rows, setRows] = useState<SimilarRow[] | null>(null);
  const [err, setErr] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  async function archiveRow(r: SimilarRow) {
    setBusy(r.id);
    setMsg(null);
    const res = await request(API, "PATCH", { ids: [r.id], set: { archived: true } });
    setBusy(null);
    if (!res.ok) return setMsg({ ok: false, text: res.error });
    setRows((list) => list?.map((x) => (x.id === r.id ? { ...x, archived: true } : x)) ?? null);
    setMsg({ ok: true, text: "Tekrar arşive kaldırıldı; havuzda ve sınav kurarken görünmez." });
    router.refresh();
  }

  async function deleteRow(r: SimilarRow) {
    if (!confirm("Bu tekrar silinsin mi? Bu işlem geri alınamaz.")) return;
    setBusy(r.id);
    setMsg(null);
    const res = await request(`${API}/bulk-delete`, "POST", { ids: [r.id] });
    setBusy(null);
    if (!res.ok) return setMsg({ ok: false, text: res.error });
    setRows((list) => list?.filter((x) => x.id !== r.id) ?? null);
    setMsg({ ok: true, text: "Tekrar silindi." });
    router.refresh();
  }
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
  // Son tekrar silindiyse liste boşalır; sonucu bildiren ileti yine görünsün
  if (!rows.length) return msg ? <p className={`text-xs ${msg.ok ? "text-emerald-700" : "text-red-700"}`}>{msg.text}</p> : null;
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
            {r.kind === "same" && !r.archived && (
              <div className="flex flex-wrap items-center gap-2 border-b border-rule/60 px-2.5 py-1.5 text-xs">
                <button type="button" className="btn-secondary px-2 py-0.5 text-xs" disabled={!!busy} onClick={() => archiveRow(r)}>
                  Bu tekrarı arşive kaldır
                </button>
                {r.used ? (
                  <span className="text-lead">Sınavda ya da çalışma kağıdında kullanıldı: silinmez, arşivde eski kitapçıklarda yerinde kalır.</span>
                ) : (
                  <button type="button" className="link-danger" disabled={!!busy} onClick={() => deleteRow(r)}>
                    Sil
                  </button>
                )}
              </div>
            )}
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
      {msg && <p className={`text-xs ${msg.ok ? "text-emerald-700" : "text-red-700"}`}>{msg.text}</p>}
      <p className="text-xs text-lead">
        Aynı soru: olası tekrar. Tekrarı yukarıdan arşive kaldırın ya da silin; bu soruyu elemek için alttaki &quot;Arşive kaldır&quot;ı kullanın. Benzer soru: aynı kalıp, başka sayılar; aynı denemede birlikte kullanmayın.
      </p>
    </div>
  );
}
