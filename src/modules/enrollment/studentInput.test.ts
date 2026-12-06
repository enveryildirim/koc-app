import { describe, expect, it } from "vitest";
import { cleanStudent } from "./studentInput";

describe("cleanStudent", () => {
  it("kırpar, boşlukları numaradan atar, boş sınıfı null yapar", () => {
    expect(cleanStudent({ studentNo: " 12 3 ", firstName: " Ali ", lastName: "Kaya", classroomId: "", external: true }).data).toEqual({
      studentNo: "123",
      firstName: "Ali",
      lastName: "Kaya",
      classroomId: null,
      phone: "",
      parentName: "",
      parentPhone: "",
      external: true,
    });
  });

  it("Excel'den sayı olarak gelen hücreleri kabul eder", () => {
    expect(cleanStudent({ studentNo: 42, firstName: "Ali", lastName: "Kaya", phone: 5551234 }).data).toMatchObject({ studentNo: "42", phone: "5551234" });
  });

  it("geçersiz numarada ve eksik adda Türkçe ileti döner (fırlatmaz)", () => {
    expect(cleanStudent({ studentNo: "1234567", firstName: "Ali", lastName: "Kaya" }).error).toMatch(/1–6 haneli/);
    expect(cleanStudent({ firstName: "Ali", lastName: "Kaya" }).error).toMatch(/1–6 haneli/);
    expect(cleanStudent({ studentNo: "5", firstName: "Ali", lastName: " " }).error).toBe("Ad ve soyad gerekli.");
    expect(cleanStudent(null).error).toBeTruthy();
  });
});
