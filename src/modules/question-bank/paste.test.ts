import { expect, it } from "vitest";
import { looksUnsplit, PASTE_FORMAT_PROMPT, splitPasted } from "./paste";

it("biçimlendirme komutundaki dört örneği yapıştırma ekranı okur", () => {
  const examples = PASTE_FORMAT_PROMPT.match(/\n\n(1\. [\s\S]+)$/)?.[1] ?? "";
  const questions = splitPasted(examples).map(({ no, type, answer, explanation, options }) => ({ no, type, answer, explanation, options }));

  expect(questions).toEqual([
    { no: 1, type: "MC", answer: "B", explanation: "4 + 4 + 4 = 12.", options: ["7", "12", "14", "16"] },
    { no: 2, type: "TF", answer: "D", explanation: "", options: [] },
    { no: 3, type: "FILL", answer: "3", explanation: "", options: [] },
    { no: 4, type: "OPEN", answer: "", explanation: "", options: [] },
  ]);
});

it("kod bloğu işaretiyle kopyalanan yapay zekâ çıktısında işaretler soruya karışmaz", () => {
  const questions = splitPasted("```text\n1. 2 + 2 kaçtır?\nA) 3\nB) 4\nCevap: B\nÇözüm: Toplanır.\n\n2. ( ) 9 asaldır.\nCevap: Yanlış\n```");

  expect(questions).toMatchObject([
    { no: 1, type: "MC", stem: "2 + 2 kaçtır?", options: ["3", "4"], answer: "B", explanation: "Toplanır." },
    { no: 2, type: "TF", stem: "9 asaldır.", answer: "Y" },
  ]);
});

it("yalnızca bölünememiş görünen metinde yapay zekâ önerilir", () => {
  const unsplit = (text: string) => looksUnsplit(text, splitPasted(text));

  expect(unsplit("")).toBe(false);
  expect(unsplit("1. 2 + 2 kaçtır?\nA) 3\nB) 4")).toBe(false);
  expect(unsplit("1. Fiili tanımlayın.\n2. İsmi tanımlayın.")).toBe(false);
  expect(unsplit("Bir paragraf.\n\nBaşka bir paragraf.")).toBe(true);
  expect(unsplit("uzun metin ".repeat(80))).toBe(true);
});

it.each([
  ["yan yana küçük harf", "a) İstanbul b) Ankara c) İzmir d) Bursa"],
  ["parantezli, yan yana", "(A) İstanbul (B) Ankara (C) İzmir (D) Bursa"],
  ["parantezli, alt alta", "(A) İstanbul\n(B) Ankara\n(C) İzmir\n(D) Bursa"],
  ["iki satıra bölünmüş", "a) İstanbul b) Ankara\nc) İzmir d) Bursa"],
])("şıklar tanınır: %s", (_, options) => {
  expect(splitPasted(`1. Başkent neresidir?\n${options}\nCevap: B`)).toMatchObject([
    { type: "MC", stem: "Başkent neresidir?", options: ["İstanbul", "Ankara", "İzmir", "Bursa"], answer: "B", doubt: "" },
  ]);
});

it("ayrılamayan şık metinden silinmez, uyarı verilir", () => {
  const [q] = splitPasted("1. Hangisi doğrudur?\na) Yalnız biri");
  expect(q).toMatchObject({ type: "OPEN", stem: "Hangisi doğrudur?\nA) Yalnız biri" });
  expect(q.doubt).not.toBe("");
});

it("numaralı öncüller tahminle birleştirilmez, uyarı verilir", () => {
  const doubts = (text: string) => splitPasted(text).filter((q) => q.doubt).length;

  expect(doubts("1. Verilenlerden;\n1. Demir\n2. Bakır\n3. Cam\nhangileri metaldir?\nA) Yalnız 1\nB) 1 ve 2")).toBeGreaterThan(0);
  expect(doubts("1. Birinci?\nA) x\nB) y\n2. İkinci?\nA) x\nB) y\nÇözüm: Adımlar\n1. Topla\n2. Böl")).toBe(0);
  expect(doubts("1. Verilenlerden;\nI. Demir\nII. Cam\nhangisi metaldir?\nA) I\nB) II")).toBe(0);
});
