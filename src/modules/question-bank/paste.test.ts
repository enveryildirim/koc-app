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
