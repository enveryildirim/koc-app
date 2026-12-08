"use client";
import { useState } from "react";
import { send as request } from "@/shared/ui/request";
import { useRouter } from "next/navigation";
import type { BankUsage, QuestionPatch } from "../index";
import Drawer from "@/shared/ui/Drawer";
import BulkEditDrawer from "./BulkEditDrawer";
import QuestionCard from "./QuestionCard";
import SelectionBar from "./SelectionBar";
import UsageDetail from "./UsageDetail";
import { API, type BulkResult, type GridItem } from "./gridShared";

export type { GridItem } from "./gridShared";

/**
 * Havuzdaki sorular: kart ızgarası, karttan cevap işaretleme (türüne göre).
 * Soru seçilince üstteki satır seçim çubuğuna döner (onayla / bilgilerini değiştir / arşive kaldır / sil);
 * bilgileri değiştirme yan panelde yapılır, yalnız doldurulan alanlar değişir.
 */
export default function QuestionGrid({
  items,
  institutionId,
  subjects,
  topics,
  grades,
  usage = {},
  similar = {},
  duplicates,
  archive = false,
  review = false,
  reviewAll,
  resultCount,
}: {
  items: GridItem[];
  institutionId: string;
  subjects: string[];
  topics: Record<string, string[]>;
  /** Düzey seçenekleri: sınıfların düzeyi (ör. Seviye-2), müfredat ve havuzdaki sorular; sabit liste yok */
  grades: string[];
  /** Sayfadaki soruların kullanım geçmişi (kullanılmamışlar yok) */
  usage?: Record<string, BankUsage>;
  /** Sayfadaki soruların benzer soru sayıları (benzeri olmayanlar yok) */
  similar?: Record<string, { same: number; sibling: number }>;
  /** Tekrar süzgeci açıkken: sayfadaki soruların grup numarası ve her grupta kalacak soru(lar) */
  duplicates?: { group: Record<string, number>; keep: string[] };
  /** Arşiv görünümü: toplu işlem "Arşivden çıkar" olur */
  archive?: boolean;
  /** Onay bekleyenler görünümü: toplu işlemlerin başında "Onayla" olur */
  review?: boolean;
  /** Onay görünümünde süzgece (ve seçili gruba) uyan bütün soruların kimlikleri (sayfasız): "tümünü onayla / sil" */
  reviewAll?: { ids: string[]; group: string | null };
  resultCount: number;
}) {
  const router = useRouter();
  // Panelde açık soru: listeden düşse de (ör. tekrar süzgecinde son tekrarı silinince) kullanıcı kapatana kadar açık kalır
  const [opened, setOpened] = useState<GridItem | null>(null);
  const shown = opened ? (items.find((i) => i.id === opened.id) ?? opened) : undefined;
  const [sel, setSel] = useState<Set<string>>(new Set());
  const [editing, setEditing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  /** Toplu düzenleme (PATCH) ya da toplu silme (bulk-delete; DELETE gövde taşımaz). */
  async function send(method: "PATCH" | "DELETE", ids: string[], set?: QuestionPatch) {
    setBusy(true);
    setMsg(null);
    const r = method === "PATCH" ? await request<BulkResult>(API, "PATCH", { ids, set }) : await request<BulkResult>(`${API}/bulk-delete`, "POST", { ids });
    setBusy(false);
    if (!r.ok) {
      setMsg({ ok: false, text: r.error });
      return false;
    }
    router.refresh();
    return r.data;
  }

  async function removeSelected() {
    const used = [...sel].filter((id) => usage[id]).length;
    const warn = used
      ? `\n\n${used} tanesi sınav ya da çalışma kağıdında kullanıldı; silinirse o kitapçıklarda yerleri boş kalır. Silmek yerine arşive kaldırabilirsiniz.`
      : "";
    if (!confirm(`${sel.size} soru havuzdan silinsin mi? Bu işlem geri alınamaz.${warn}`)) return;
    if (await send("DELETE", [...sel])) setSel(new Set());
  }

  /** Arşive kaldırma / arşivden çıkarma: soru silinmez, eski kitapçıklarda yerinde kalır. */
  async function setArchived(ids: string[], archived: boolean) {
    const r = await send("PATCH", ids, { archived });
    if (r) {
      setSel(new Set());
      setOpened(null);
      setMsg({ ok: true, text: archived ? `${ids.length} soru arşive kaldırıldı; havuzda ve sınav kurarken görünmez, eski kitapçıklarda yerinde kalır.` : `${ids.length} soru arşivden çıkarıldı.` });
    }
  }

  /** Onay: yapay zekâ ile eklenen soru havuza ve sınav kurma ekranına geçer. */
  async function approve(ids: string[]) {
    const r = await send("PATCH", ids, { approved: true });
    if (r) {
      setSel(new Set());
      setMsg({ ok: true, text: `${ids.length} soru onaylandı; artık havuzda ve sınav kurarken görünür.` });
    }
  }

  /** Listedeki (bütün sayfalar) onay bekleyenlerin tümü: onayla ya da sil. */
  async function allInList(action: "approve" | "delete") {
    const ids = reviewAll?.ids ?? [];
    if (!ids.length) return;
    if (action === "approve") {
      const risky = reviewAll?.group === "tekrar" || reviewAll?.group === "not" || reviewAll?.group === "cevap";
      if (!confirm(`Listedeki ${ids.length} soru onaylansın mı?${risky ? "\n\nBu gruptaki soruların her birinde incelenmesi gereken bir durum var." : ""}`)) return;
      await approve(ids);
    } else {
      if (!confirm(`Listedeki ${ids.length} soru silinsin mi? Bu işlem geri alınamaz.`)) return;
      const r = await send("DELETE", ids);
      if (r) {
        setSel(new Set());
        setMsg({ ok: true, text: `${ids.length} soru silindi.` });
      }
    }
  }

  async function removeOne(id: string) {
    if (!confirm("Bu soru silinsin mi? Bu işlem geri alınamaz.")) return;
    if (await send("DELETE", [id])) setMsg({ ok: true, text: "Soru silindi." });
  }

  const toggle = (id: string) =>
    setSel((s) => {
      const n = new Set(s);
      if (n.has(id)) n.delete(id);
      else n.add(id);
      return n;
    });
  const allSelected = items.length > 0 && items.every((i) => sel.has(i.id));
  const chosen = items.filter((i) => sel.has(i.id));

  return (
    <div>
      {/* Seçim yokken: tümünü seç (+ onay görünümünde listedekilerin tümü); seçim varken aynı satır yapışkan seçim çubuğu olur */}
      <SelectionBar
        count={sel.size}
        allSelected={allSelected}
        busy={busy}
        archive={archive}
        review={review}
        reviewAll={reviewAll}
        resultCount={resultCount}
        onToggleAll={() => setSel(allSelected ? new Set() : new Set(items.map((i) => i.id)))}
        onApprove={() => approve([...sel])}
        onEdit={() => setEditing(true)}
        onArchive={() => setArchived([...sel], !archive)}
        onRemove={removeSelected}
        onClear={() => setSel(new Set())}
        onAllInList={allInList}
        onPickDuplicates={
          duplicates
            ? () => {
                const keep = new Set(duplicates.keep);
                setSel(new Set(items.filter((i) => duplicates.group[i.id] && !keep.has(i.id)).map((i) => i.id)));
              }
            : undefined
        }
      />
      {msg && <p className={`mb-2 text-sm ${msg.ok ? "text-emerald-700" : "text-red-700"}`}>{msg.text}</p>}

      <BulkEditDrawer
        open={editing && sel.size > 0}
        ids={[...sel]}
        chosen={chosen}
        subjects={subjects}
        topics={topics}
        grades={grades}
        busy={busy}
        msg={msg}
        setMsg={setMsg}
        send={send}
        onClose={() => setEditing(false)}
      />

      <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">
        {items.map((q) => (
          <QuestionCard
            key={q.id}
            q={q}
            selected={sel.has(q.id)}
            similar={similar[q.id]}
            duplicate={duplicates?.group[q.id] ? { group: duplicates.group[q.id], keep: duplicates.keep.includes(q.id) } : undefined}
            usage={usage[q.id]}
            busy={busy}
            onToggle={() => toggle(q.id)}
            onOpen={() => setOpened(q)}
            onSetAnswer={(answer) => send("PATCH", [q.id], { answer })}
            onRemove={() => removeOne(q.id)}
            onApprove={() => approve([q.id])}
          />
        ))}
      </ul>

      <Drawer open={!!shown} title="Soru ayrıntısı" size="wide" initialFocus="close" onClose={() => setOpened(null)}>
        {shown && (
          <UsageDetail
            key={shown.id}
            q={shown}
            institutionId={institutionId}
            u={usage[shown.id]}
            busy={busy}
            onDifficulty={(d) => send("PATCH", [shown.id], { difficulty: d })}
            onArchive={() => setArchived([shown.id], !shown.archived)}
            onNotes={async (set) => {
              if (await send("PATCH", [shown.id], set)) setMsg({ ok: true, text: "Çözüm ve kaynak kaydedildi." });
            }}
          />
        )}
      </Drawer>
    </div>
  );
}
