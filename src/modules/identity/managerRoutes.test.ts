import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

/**
 * Etüt mesulü kurum panelini kullanır, yönetimi kullanamaz. Bu test yönetim rotalarının yalnız kurum yöneticisine
 * açık kaldığını dosya düzeyinde denetler: yeni bir rota eklenince de yetki kontrolü unutulmasın.
 */
const root = join(__dirname, "../../..");

function routes(dir: string): string[] {
  const abs = join(root, dir);
  return readdirSync(abs).flatMap((name) => {
    const p = join(abs, name);
    if (statSync(p).isDirectory()) return routes(join(dir, name));
    return name === "route.ts" ? [join(dir, name)] : [];
  });
}

const MANAGER_APIS = ["teachers", "curriculum", "catalog", "settings", "academic-years", "aol-sync"].flatMap((d) => routes(`src/app/api/org/${d}`));
const MANAGER_PAGES = ["personel", "egitim-yillari", "mufredat", "ogrenciler/aol-aktarimi"].map((d) => `src/app/kurum/${d}/page.tsx`);

describe("yönetim yalnız kurum yöneticisine açık", () => {
  it("rotalar bulunuyor", () => {
    expect(MANAGER_APIS.length).toBeGreaterThan(15);
  });

  it.each(MANAGER_APIS)("%s accountOwnerOrThrow kullanır", (file) => {
    const src = readFileSync(join(root, file), "utf8");
    expect(src).toContain("accountOwnerOrThrow()");
    // Etüt mesulünü de geçiren genel kontrol yönetim rotasında olmamalı
    expect(src).not.toMatch(/\bownerOrThrow\(\)/);
  });

  it.each(MANAGER_PAGES)("%s requireManager kullanır", (file) => {
    expect(readFileSync(join(root, file), "utf8")).toContain("requireManager()");
  });
});
