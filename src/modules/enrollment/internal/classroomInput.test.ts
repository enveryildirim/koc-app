import { describe, expect, it } from "vitest";
import { parseMentorInput } from "./classroomInput";

describe("parseMentorInput", () => {
  it("gönderilmemiş alan undefined, boş/null alan null olur", () => {
    expect(parseMentorInput({ name: "9-A" })).toBeUndefined();
    expect(parseMentorInput(null)).toBeUndefined();
    expect(parseMentorInput({ mentorId: null })).toBeNull();
    expect(parseMentorInput({ mentorId: "" })).toBeNull();
    expect(parseMentorInput({ mentorId: "t1" })).toBe("t1");
  });

  it("metin olmayan kimliği reddeder", () => {
    expect(() => parseMentorInput({ mentorId: 5 })).toThrow("Geçersiz değer: mentorId.");
  });
});
