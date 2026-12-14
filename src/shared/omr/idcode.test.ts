import { describe, expect, it } from "vitest";
import { decodeStudentId, encodeStudentId, ID_BITS, LEGACY_ID_BITS } from "./idcode";

describe("kişisel formun kimlik şeridi", () => {
  it.each(["1", "00042", "8000000001", "000123456789", "999999999999"])("%s kodlanıp aynen okunur", (no) => {
    const bits = encodeStudentId(no);
    expect(bits).toHaveLength(ID_BITS);
    expect(decodeStudentId(bits)).toBe(no);
  });

  it("eski şeritlerdeki numaraları geriye dönük okur", () => {
    const bits = encodeStudentId("00042", LEGACY_ID_BITS);
    expect(bits.map(Number).join("")).toBe("00000000000000101010000111100001");
    expect(decodeStudentId(bits)).toBe("42");
    expect(decodeStudentId(encodeStudentId("A-42"))).toBe("42");
  });

  it("boş (hiç işaretlenmemiş) şerit geçerli sayılmaz", () => {
    expect(decodeStudentId(Array(ID_BITS).fill(false))).toBeNull();
    expect(decodeStudentId(Array(ID_BITS).fill(true))).toBeNull();
  });

  it("tek bitlik okuma hatası sağlamayla yakalanır", () => {
    const bits = encodeStudentId("999999999999");
    for (let i = 0; i < ID_BITS; i++) {
      const bad = [...bits];
      bad[i] = !bad[i];
      expect(decodeStudentId(bad)).toBeNull();
    }
  });

  it("eksik uzunluğu ve ilgili şeride sığmayan numarayı reddeder", () => {
    expect(decodeStudentId(encodeStudentId("5").slice(1))).toBeNull();
    expect(() => encodeStudentId("1048576", LEGACY_ID_BITS)).toThrow();
    expect(() => encodeStudentId("1000000000000")).toThrow();
  });
});
