import { expect, it } from "vitest";
import { PASTE_FORMAT_PROMPT, splitPasted } from "./paste";

it("biçimlendirme komutundaki dört örneği yapıştırma ekranı okur", () => {
  const examples = PASTE_FORMAT_PROMPT.match(/\n\n(1\. [\s\S]+?)\n\nYalnızca kaynak soruları/)?.[1] ?? "";
  const questions = splitPasted(examples).map(({ no, type, answer, explanation, options }) => ({ no, type, answer, explanation, options }));

  expect(questions).toEqual([
    { no: 1, type: "MC", answer: "B", explanation: "4 + 4 + 4 = 12.", options: ["7", "12", "14", "16"] },
    { no: 2, type: "TF", answer: "D", explanation: "", options: [] },
    { no: 3, type: "FILL", answer: "3", explanation: "", options: [] },
    { no: 4, type: "OPEN", answer: "", explanation: "", options: [] },
  ]);
});
