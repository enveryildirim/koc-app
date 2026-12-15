"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import Drawer, { enterSubmits } from "@/shared/ui/Drawer";
import { send, type Method } from "@/shared/ui/request";
import { CODE_MAX } from "../index";
import type { catalogOverview } from "../internal/catalog";

type Catalog = Awaited<ReturnType<typeof catalogOverview>>;
type SubjectUses = Catalog["subjects"][number]["uses"];
type LevelUses = Catalog["levels"][number]["uses"];
type Kind = { key: string; label: string; cls: string };

type Panel =
  | { what: "subject"; id?: string; name: string; code: string; kind: string }
  | { what: "level"; id?: string; name: string; code: string };

const USE_LABELS: Record<keyof (SubjectUses & LevelUses), string> = {
  courses: "sınıf dersi",
  classrooms: "sınıf",
  questions: "soru",
  topics: "müfredat satırı",
  homeworks: "ödev",
  plans: "yıllık plan",
  periodCourses: "dönemlik ders kaydı",
  officialResults: "resmî sınav sonucu",
  schoolGrades: "okul notu",
  curriculumPlans: "yıllık plan",
};
const useKeys = Object.keys(USE_LABELS) as (keyof typeof USE_LABELS)[];

/** "3 sınıf dersi · 120 soru" (sıfırlar yazılmaz); hiç yoksa "". */
const usesText = (uses: Partial<SubjectUses & LevelUses>) =>
  useKeys
    .flatMap((key) => {
      const count = uses[key] ?? 0;
      return count > 0 ? [`${count.toLocaleString("tr-TR")} ${USE_LABELS[key]}`] : [];
    })
    .join(" · ");

/**
 * Dersler → Ders kataloğu: kurumun ders ve düzey listesi. Ad ve kod burada değişir; ad değişince bağlı her kayıt (sınıf dersi,
 * program, ödev, plan, soru, müfredat) yeni adı alır. Kullanılmayan kayıt silinebilir.
 */
export default function CatalogAdmin({ subjects, levels, kinds }: Catalog & { kinds: Kind[] }) {
  const router = useRouter();
  const [panel, setPanel] = useState<Panel | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const kindOf = (k: string) => kinds.find((x) => x.key === k);

  const open = (p: Panel) => {
    setError("");
    setPanel(p);
  };
  const close = () => {
    setError("");
    setPanel(null);
  };
  const current = panel?.id ? (panel.what === "subject" ? subjects.find((s) => s.id === panel.id) : levels.find((l) => l.id === panel.id)) : undefined;
  const base = panel?.what === "subject" ? "/api/org/catalog/subjects" : "/api/org/catalog/levels";

  async function call(url: string, method: Method, body?: unknown) {
    setBusy(true);
    setError("");
    const r = await send(url, method, body);
    setBusy(false);
    if (!r.ok) {
      setError(r.error);
      return false;
    }
    router.refresh();
    return true;
  }

  async function save() {
    if (!panel) return;
    const body = panel.what === "subject" ? { name: panel.name, code: panel.code, kind: panel.kind } : { name: panel.name, code: panel.code };
    if (await call(panel.id ? `${base}/${panel.id}` : base, panel.id ? "PATCH" : "POST", body)) close();
  }

  async function remove() {
    if (!panel?.id || !current || !confirm(`“${current.name}” katalogdan silinsin mi?`)) return;
    if (await call(`${base}/${panel.id}`, "DELETE")) close();
  }

  const renaming = !!current && !!panel && panel.name.trim() !== current.name;
  const used = current ? usesText(current.uses) : "";

  return (
    <>
      <section className="mb-6">
        <div className="mb-2 flex items-baseline justify-between gap-3">
          <h2 className="card-title">Dersler <span className="font-normal text-lead">{subjects.length}</span></h2>
          <button className="btn-secondary" onClick={() => open({ what: "subject", name: "", code: "", kind: "SCHOOL" })}>+ Ders ekle</button>
        </div>
        <div className="card overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-paper text-left text-xs text-lead">
              <tr>
                <th className="w-24 px-4 py-2.5">Kod</th>
                <th className="px-4 py-2.5">Ad</th>
                <th className="px-4 py-2.5">Kullanım</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-rule/70">
              {subjects.map((s) => (
                <tr key={s.id} className="cursor-pointer hover:bg-paper" onClick={() => open({ what: "subject", id: s.id, name: s.name, code: s.code, kind: s.kind })}>
                  <td className="num px-4 py-2 font-mono text-[13px]">{s.code}</td>
                  <td className="px-4 py-2">
                    <span className="flex flex-wrap items-center gap-1.5">
                      <span className="font-medium">{s.name}</span>
                      <span className={`badge ${kindOf(s.kind)?.cls ?? ""}`}>{kindOf(s.kind)?.label ?? s.kind}</span>
                    </span>
                  </td>
                  <td className="px-4 py-2 text-[13px] text-lead">{usesText(s.uses) || "Kullanılmıyor"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section>
        <div className="mb-2 flex items-baseline justify-between gap-3">
          <h2 className="card-title">Düzeyler <span className="font-normal text-lead">{levels.length}</span></h2>
          <button className="btn-secondary" onClick={() => open({ what: "level", name: "", code: "" })}>+ Düzey ekle</button>
        </div>
        <div className="card overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-paper text-left text-xs text-lead">
              <tr>
                <th className="w-24 px-4 py-2.5">Kod</th>
                <th className="px-4 py-2.5">Ad</th>
                <th className="px-4 py-2.5">Kullanım</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-rule/70">
              {levels.map((l) => (
                <tr key={l.id} className="cursor-pointer hover:bg-paper" onClick={() => open({ what: "level", id: l.id, name: l.name, code: l.code })}>
                  <td className="num px-4 py-2 font-mono text-[13px]">{l.code}</td>
                  <td className="px-4 py-2 font-medium">{l.name}</td>
                  <td className="px-4 py-2 text-[13px] text-lead">{usesText(l.uses) || "Kullanılmıyor"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <Drawer
        open={!!panel}
        title={panel ? `${panel.what === "subject" ? "Ders" : "Düzey"} ${panel.id ? "düzenle" : "ekle"}` : ""}
        onClose={close}
        footer={
          <>
            <button className="btn-primary" disabled={busy || !panel?.name.trim()} onClick={save}>Kaydet</button>
            <button className="btn text-lead" onClick={close}>Vazgeç</button>
            {panel?.id && (
              <button
                className="link-danger ml-auto"
                disabled={busy || !!used}
                title={used ? "Kullanılan kayıt silinemez" : undefined}
                onClick={remove}
              >
                Sil
              </button>
            )}
          </>
        }
      >
        {panel && (
          <form className="space-y-3" onSubmit={(e) => e.preventDefault()} onKeyDown={enterSubmits(() => panel.name.trim() && save())}>
            <div>
              <label className="label" htmlFor="cat-name">Ad</label>
              <input
                id="cat-name"
                className="input"
                placeholder={panel.what === "subject" ? "ör. İlmihal" : "ör. 9, LGS, Seviye-2"}
                value={panel.name}
                onChange={(e) => setPanel({ ...panel, name: e.target.value })}
              />
              {renaming && used && <p className="mt-1 text-[12.5px] text-amber-800">Yeni ad her yere yansır: {used}.</p>}
            </div>
            <div>
              <label className="label" htmlFor="cat-code">Kod</label>
              <input
                id="cat-code"
                className="input font-mono uppercase"
                maxLength={CODE_MAX}
                placeholder={panel.id ? "" : "Boş bırakılırsa addan önerilir"}
                value={panel.code}
                onChange={(e) => setPanel({ ...panel, code: e.target.value })}
              />
              <p className="mt-1 text-[12.5px] text-lead">Kurumda tekil kısa kod (harf ve rakam). İçe aktarma ve eşleştirmede kullanılır.</p>
            </div>
            {panel.what === "subject" && (
              <div>
                <label className="label" htmlFor="cat-kind">Tür</label>
                <select id="cat-kind" className="input" value={panel.kind} onChange={(e) => setPanel({ ...panel, kind: e.target.value })}>
                  {kinds.map((k) => <option key={k.key} value={k.key}>{k.label}</option>)}
                </select>
                <p className="mt-1 text-[12.5px] text-lead">Sınıfa ders eklerken varsayılan tür. Etüt türündeki dersler soru havuzunda ve müfredatta seçenek olmaz.</p>
              </div>
            )}
            {current && !used && <p className="text-[13px] text-lead">Bu kayıt hiçbir yerde kullanılmıyor; silinebilir.</p>}
            {error && <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>}
          </form>
        )}
      </Drawer>
    </>
  );
}
