"use client";
import BankExamMeta from "./BankExamMeta";
import BankExamPool from "./BankExamPool";
import BankExamPreview from "./BankExamPreview";
import BankExamSectionTabs from "./BankExamSectionTabs";
import BankExamSelected from "./BankExamSelected";
import StudentExamTopicPicker from "./StudentExamTopicPicker";
import { useBankExamBuilder, type BankExamBuilderProps } from "./useBankExamBuilder";

/** Havuzdan deneme kurma: bölüm seç, havuzdan soru ekle (elle ya da zorluk dağılımıyla rastgele), sırala, oluştur. */
export default function BankExamBuilder(props: BankExamBuilderProps) {
  const b = useBankExamBuilder(props);
  const { total, busy, created, create, isEdit, preview, setPreview, meta, suggestedName, secs, byId } = b;

  return (
    <div>
      {/* Deneme bilgileri */}
      <BankExamMeta b={b} />
      {!!props.studentSetup?.courses.length && <StudentExamTopicPicker b={b} setup={props.studentSetup} similar={props.similar ?? {}} />}

      {/* Bölümler */}
      <BankExamSectionTabs b={b} />

      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
        {/* Havuz */}
        <BankExamPool b={b} />

        {/* Seçilen sorular */}
        <BankExamSelected b={b} />
      </div>
      {/* Telefonda / dar ekranda: seçilenler havuzun altında kalır; özet ve işlemler hep görünsün */}
      <div className="h-16 lg:hidden" aria-hidden="true" />
      <div className="fixed inset-x-0 bottom-0 z-40 flex items-center gap-2 border-t border-rule bg-surface px-4 py-2.5 shadow-[0_-2px_8px_rgba(0,0,0,0.06)] lg:hidden">
        <a href="#secilenler" className="num mr-auto text-sm font-semibold underline decoration-dotted underline-offset-2">{total} soru seçildi</a>
        <button className="btn-secondary py-1" disabled={!total} onClick={() => setPreview(true)}>Önizle</button>
        <button className="btn-primary py-1" disabled={busy || !!created} onClick={create}>{isEdit ? "Kaydet" : "Oluştur"}</button>
      </div>
      {preview && (
        <BankExamPreview name={meta.name.trim() || suggestedName} secs={secs} byId={byId} contents={b.contents}
          error={b.contentError} reload={b.reloadContents} onClose={() => setPreview(false)} />
      )}
    </div>
  );
}
