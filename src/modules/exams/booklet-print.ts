export type BookletPrintQuery = Partial<Record<"k" | "sutun" | "cevap" | "optik" | "cozum" | "ogretmen" | "qr" | "kopya" | "gorunum", string>>;

export type BookletDocumentId = "kitapcik" | "ogretmen" | "optik" | "cevap" | "cozum";
type BookletDocument = { id: BookletDocumentId; label: string; printLabel: string; bulk: boolean };

export function bookletPrintState(query: BookletPrintQuery, { worksheet, solvable, questionCount }: {
  worksheet: boolean; solvable: boolean; questionCount: number;
}) {
  // Eski öğrenci kopyası bağlantılarında saklanan öğretmen tercihleri baskıya dahil edilmez.
  const withTeacher = query.kopya !== "ogrenci" && query.ogretmen === "1";
  const withKey = query.kopya !== "ogrenci" && (query.cevap === "1" || (query.kopya === "ogretmen" && query.cevap !== "0"));
  const withSol = query.kopya !== "ogrenci" && solvable && query.cozum === "1";
  const withForm = !worksheet && query.optik === "1";
  const withQr = query.qr !== "0";
  const cols: 1 | 2 = query.sutun === "1" || (query.sutun !== "2" && questionCount <= 5) ? 1 : 2;
  const documents: BookletDocument[] = [{
    id: "kitapcik", label: worksheet ? "Çalışma kâğıdı" : "Kitapçık",
    printLabel: worksheet ? "Çalışma kâğıdını yazdır" : "Kitapçığı yazdır", bulk: true,
  }];
  documents.push({ id: "ogretmen", label: "Öğretmen nüshası", printLabel: "Öğretmen nüshasını yazdır", bulk: withTeacher });
  if (!worksheet) documents.push({ id: "optik", label: "Optik form", printLabel: "Optik formu yazdır", bulk: withForm });
  documents.push({ id: "cevap", label: "Cevap anahtarı", printLabel: "Cevap anahtarını yazdır", bulk: withKey });
  if (solvable) documents.push({ id: "cozum", label: "Çözümler", printLabel: "Çözümleri yazdır", bulk: withSol });
  const preview = documents.find((document) => document.id === query.gorunum) ?? documents[0];

  function link(patch: BookletPrintQuery) {
    const params = new URLSearchParams({
      k: query.k ?? "A",
      sutun: String(cols),
      ogretmen: withTeacher ? "1" : "0",
      cevap: withKey ? "1" : "0",
      optik: withForm ? "1" : "0",
      cozum: withSol ? "1" : "0",
      qr: withQr ? "1" : "0",
      gorunum: preview.id,
      ...patch,
    });
    return `?${params}`;
  }

  return { cols, withTeacher, withForm, withKey, withSol, withQr, documents, preview, link };
}
