"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import ActionMenu, { menuItem } from "@/shared/ui/ActionMenu";
import Drawer, { enterSubmits } from "@/shared/ui/Drawer";
import { send } from "@/shared/ui/request";

/**
 * Dönem denemesinin ⋯ menüsü. Kitapçıklar oluştuğu için içerik değişmez: ad ve tarih düzeltilir,
 * soru veya kapsam değişikliği yeni taslağa kopyalanarak yapılır, deneme silinmez arşivlenir.
 */
export default function PeriodExamActions({ examId, name, date, archived, manager, canCopy }: {
  examId: string;
  name: string;
  date: string;
  archived: boolean;
  manager: boolean;
  canCopy: boolean;
}) {
  const router = useRouter();
  const [editing, setEditing] = useState(false);
  const [form, setForm] = useState({ name, date });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const url = `/api/org/exams/personalized/${examId}`;
  if (!manager && !canCopy) return null;

  async function run(method: "POST" | "PATCH", body?: unknown) {
    setBusy(true);
    setError("");
    const result = await send<{ id?: string }>(url, method, body);
    setBusy(false);
    if (!result.ok) {
      setError(result.error);
      if (!editing) alert(result.error);
      return null;
    }
    return result.data;
  }

  async function saveDetails() {
    if (!await run("PATCH", { action: "details", ...form })) return;
    setEditing(false);
    router.refresh();
  }

  return (
    <>
      <ActionMenu>
        {manager && <button type="button" className={menuItem} onClick={() => { setForm({ name, date }); setError(""); setEditing(true); }}>Deneme bilgilerini düzenle</button>}
        {canCopy && <button type="button" data-stay className={menuItem} disabled={busy} onClick={async () => {
          const draft = await run("POST");
          if (draft?.id) router.push(`/kurum/denemeler/kisisel?draft=${encodeURIComponent(draft.id)}`);
        }}>{busy ? "Kopyalanıyor…" : "Yeni deneme olarak kopyala"}</button>}
        {manager && <button type="button" data-stay className={menuItem} disabled={busy} onClick={async () => {
          if (!archived && !confirm("Deneme aktif listeden kaldırılsın mı? Sonuçlar, karneler ve öğrenci geçmişi korunur, arşivden geri alınabilir.")) return;
          if (await run("PATCH", { action: "archive", archived: !archived })) router.refresh();
        }}>{archived ? "Arşivden çıkar" : "Arşivle"}</button>}
      </ActionMenu>
      <Drawer open={editing} title="Deneme bilgilerini düzenle" onClose={() => setEditing(false)}
        footer={<>
          <button type="button" className="btn-primary" disabled={busy} onClick={() => void saveDetails()}>{busy ? "Kaydediliyor…" : "Kaydet"}</button>
          <button type="button" className="btn-secondary" onClick={() => setEditing(false)}>Vazgeç</button>
        </>}>
        <div className="space-y-3" onKeyDown={enterSubmits(() => void saveDetails())}>
          <label className="grid gap-1 text-sm">Deneme adı
            <input className="input" maxLength={120} value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
          </label>
          <label className="grid gap-1 text-sm">Tarih
            <input className="input" type="date" value={form.date} onChange={(e) => setForm({ ...form, date: e.target.value })} />
          </label>
          <p className="text-sm text-lead">Sorular, kapsam ve basılmış formlar değişmez. İçeriği değiştirmek için denemeyi yeni taslağa kopyalayın.</p>
          {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
        </div>
      </Drawer>
    </>
  );
}
