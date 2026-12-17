import { describe, expect, it } from "vitest";
import { applyTopicDown, reorderAndRenumber } from "./crop-numbering";

describe("reorderAndRenumber", () => {
  it("numaralı kutularda sürükle-bırak sonrası numaraları yeni sıraya göre yeniden atar", () => {
    const items = [
      { id: "a", number: "5" },
      { id: "b", number: "6" },
      { id: "c", number: "7" },
    ];
    const out = reorderAndRenumber(items, 2, 0);
    expect(out.map((x) => `${x.id}:${x.number}`)).toEqual(["c:5", "a:6", "b:7"]);
  });

  it("numarasız kutularda yalnızca sırayı değiştirir", () => {
    const items: { id: string; number?: string }[] = [{ id: "a" }, { id: "b" }, { id: "c" }];
    const out = reorderAndRenumber(items, 0, 2);
    expect(out).toEqual([{ id: "b" }, { id: "c" }, { id: "a" }]);
  });
});

describe("applyTopicDown", () => {
  it("konuyu sonraki boş sorulara uygular, farklı özel konuda durur", () => {
    const items = [
      { id: "1", topic: "Harf-i Med" },
      { id: "2", topic: "" },
      { id: "3", topic: "  " },
      { id: "4", topic: "İdgam" },
      { id: "5", topic: "" },
    ];
    const out = applyTopicDown(items, 0);
    expect(out.map((x) => x.topic)).toEqual(["Harf-i Med", "Harf-i Med", "Harf-i Med", "İdgam", ""]);
  });
});
