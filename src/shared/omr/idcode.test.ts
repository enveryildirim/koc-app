import { describe, expect, it } from "vitest";
import { decodeStudentId, encodeStudentId, ID_BITS } from "./idcode";

describe("kişisel formun kimlik şeridi", () => {
  it.each(["1", "42", "123456", "1048575"])("%s kodlanıp aynen okunur", (no) => {
    const bits = encodeStudentId(no);
    expect(bits).toHaveLength(ID_BITS);
    expect(decodeStudentId(bits)).toBe(no);
  });

  it("baştaki sıfırlar ve rakam dışı karakterler anlamsızdır", () => {
    expect(decodeStudentId(encodeStudentId("00042"))).toBe("42");
    expect(decodeStudentId(encodeStudentId("A-42"))).toBe("42");
  });

  it("boş (hiç işaretlenmemiş) şerit geçerli sayılmaz", () => {
    expect(decodeStudentId(Array(ID_BITS).fill(false))).toBeNull();
    expect(decodeStudentId(Array(ID_BITS).fill(true))).toBeNull();
  });

  it("tek bitlik okuma hatası sağlamayla yakalanır", () => {
    const bits = encodeStudentId("123456");
    for (let i = 0; i < ID_BITS; i++) {
      const bad = [...bits];
      bad[i] = !bad[i];
      expect(decodeStudentId(bad)).toBeNull();
    }
  });

  it("eksik uzunluk null; 20 bite sığmayan numara hata", () => {
    expect(decodeStudentId(encodeStudentId("5").slice(1))).toBeNull();
    expect(() => encodeStudentId("1048576")).toThrow();
  });
});
