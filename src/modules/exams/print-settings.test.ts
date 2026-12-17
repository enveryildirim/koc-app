import { describe, expect, it } from "vitest";
import { DEFAULT_PRINT_SETTINGS, parsePrintSettings } from "./print-settings";

describe("parsePrintSettings", () => {
  it("boş veya bozuk JSON'da varsayılanları döner", () => {
    expect(parsePrintSettings("")).toEqual(DEFAULT_PRINT_SETTINGS);
    expect(parsePrintSettings(null)).toEqual(DEFAULT_PRINT_SETTINGS);
    expect(parsePrintSettings("{bozuk")).toEqual(DEFAULT_PRINT_SETTINGS);
  });

  it("geçerli ayarları okur, geçersiz değerleri varsayılana düşürür", () => {
    const parsed = parsePrintSettings(
      JSON.stringify({
        fontSize: "large",
        arabicScale: 1.5,
        density: "compact",
        sectionBreaks: false,
        quote: "İlim Çin'de de olsa gidip alınız.",
        cover: true,
        coverNotes: "Kural 1\nKural 2",
        coverSignature: false,
      }),
    );
    expect(parsed).toEqual({
      fontSize: "large",
      arabicScale: 1.5,
      density: "compact",
      sectionBreaks: false,
      quote: "İlim Çin'de de olsa gidip alınız.",
      cover: true,
      coverNotes: "Kural 1\nKural 2",
      coverSignature: false,
    });

    const partial = parsePrintSettings(JSON.stringify({ fontSize: "devasa", arabicScale: 99, density: "yok" }));
    expect(partial.fontSize).toBe("normal");
    expect(partial.arabicScale).toBe(1.25);
    expect(partial.density).toBe("normal");
  });
});
