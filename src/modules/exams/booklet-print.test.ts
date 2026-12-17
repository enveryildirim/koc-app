import { describe, expect, it } from "vitest";
import { bookletPrintState, type BookletPrintQuery } from "./booklet-print";

const exam = { worksheet: false, solvable: true, questionCount: 3 };
const queryFrom = (href: string): BookletPrintQuery => Object.fromEntries(new URLSearchParams(href));

describe("kitapçık baskısı", () => {
  it("bütün uygun belgeleri sekmeye koyar ve toplu baskıya kitapçıkla başlar", () => {
    const state = bookletPrintState({}, exam);
    expect(state.documents.map((doc) => doc.id)).toEqual(["kitapcik", "ogretmen", "optik", "cevap", "cozum"]);
    expect(state.documents.filter((doc) => doc.bulk).map((doc) => doc.id)).toEqual(["kitapcik"]);
    expect(state.preview.id).toBe("kitapcik");
  });

  it("toplu baskıya dahil edilmeyen optik form ayrı önizlenebilir", () => {
    const state = bookletPrintState({ gorunum: "optik" }, exam);
    expect(state.preview).toMatchObject({ id: "optik", printLabel: "Optik formu yazdır", bulk: false });
  });

  it("önizleme belgesi değişince baskıdaki belge sırası aynı kalır", () => {
    const state = bookletPrintState({ optik: "1", cevap: "1", cozum: "1", gorunum: "optik" }, exam);
    const keyPreview = bookletPrintState(queryFrom(state.link({ gorunum: "cevap" })), exam);
    expect(state.preview.id).toBe("optik");
    expect(keyPreview.preview.id).toBe("cevap");
    expect(keyPreview.documents.filter((doc) => doc.bulk).map((doc) => doc.id)).toEqual(["kitapcik", "optik", "cevap", "cozum"]);
  });

  it("eski öğrenci bağlantısındaki öğretmen tercihleri toplu baskıya sızmaz", () => {
    const state = bookletPrintState({ kopya: "ogrenci", cevap: "1", cozum: "1", optik: "1" }, exam);
    expect(state.documents.filter((doc) => doc.bulk).map((doc) => doc.id)).toEqual(["kitapcik", "optik"]);
    expect(queryFrom(state.link({ gorunum: "cevap" }))).not.toHaveProperty("kopya");
    expect(bookletPrintState(queryFrom(state.link({ cevap: "1" })), exam).withKey).toBe(true);
  });

  it("çalışma kâğıdında optiği ve çözümü olmayan sınavda çözüm sekmesini kaldırır", () => {
    const state = bookletPrintState({ optik: "1", cozum: "1", gorunum: "optik" }, { ...exam, worksheet: true, solvable: false });
    expect(state.documents.map((doc) => doc.id)).toEqual(["kitapcik", "ogretmen", "cevap"]);
    expect(state.preview.id).toBe("kitapcik");
    expect(state.cols).toBe(1);
  });
});
