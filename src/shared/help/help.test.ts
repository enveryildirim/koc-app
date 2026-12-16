import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { HELP_TOPICS, helpFor, matchScore, videosOf } from "./index";
import type { HelpTopic } from "./types";
import { HELP_VIDEOS, TYPE_HELP_VIDEOS } from "./videos";

const APP = join(process.cwd(), "src", "app");
const pageExists = (route: string) => existsSync(join(APP, ...route.split("/").filter(Boolean), "page.tsx"));
const VIDEOS = join(process.cwd(), "public", "videolar");

/** MP4 süresi (saniye): "mvhd" kutusundaki zaman ölçeği ve süre. */
function mp4Seconds(file: string) {
  const buf = readFileSync(file);
  const at = buf.indexOf("mvhd") + 4;
  if (at < 4) throw new Error(`mvhd yok: ${file}`);
  const v1 = buf[at] === 1;
  const scale = buf.readUInt32BE(at + (v1 ? 20 : 12));
  const duration = v1 ? Number(buf.readBigUInt64BE(at + 24)) : buf.readUInt32BE(at + 16);
  return duration / scale;
}

/** src/app altındaki sayfa adresleri ("[id]" klasör adlarıyla). */
function routesUnder(dir: string, prefix = ""): string[] {
  const out: string[] = [];
  for (const name of readdirSync(dir)) {
    const full = join(dir, name);
    if (!statSync(full).isDirectory() || name.startsWith("_") || name.startsWith("(")) continue;
    const route = `${prefix}/${name}`;
    if (existsSync(join(full, "page.tsx"))) out.push(route);
    out.push(...routesUnder(full, route));
  }
  return out;
}

describe("helpFor", () => {
  const topics: HelpTopic[] = [
    { paths: ["/kurum/denemeler"], title: "Liste", purpose: "" },
    { paths: ["/kurum/denemeler/[id]"], title: "Deneme", purpose: "" },
    { paths: ["/kurum/denemeler/yeni"], title: "Yeni", purpose: "" },
  ];

  it("sabit parçası çok olan konuyu seçer", () => {
    expect(helpFor("/kurum/denemeler/yeni", topics)?.title).toBe("Yeni");
    expect(helpFor("/kurum/denemeler/cmx123", topics)?.title).toBe("Deneme");
    expect(helpFor("/kurum/denemeler", topics)?.title).toBe("Liste");
    expect(helpFor("/kurum/denemeler/", topics)?.title).toBe("Liste");
  });

  it("uyan konu yoksa null döner", () => {
    expect(helpFor("/kurum/bilinmeyen", topics)).toBeNull();
    expect(helpFor("/kurum/denemeler/a/b", topics)).toBeNull();
  });

  it("[id] yalnızca tek parçaya uyar", () => {
    expect(matchScore("/kurum/ogrenciler/[id]", "/kurum/ogrenciler/x")).toBe(2);
    expect(matchScore("/kurum/ogrenciler/[id]", "/kurum/ogrenciler")).toBe(-1);
  });
});

describe("yardım içeriği", () => {
  it("her konu adresinin bir sayfası var", () => {
    for (const t of HELP_TOPICS) for (const p of t.paths) expect(pageExists(p), `${t.title}: ${p}`).toBe(true);
  });

  it("bir adres tek konuda", () => {
    const seen = new Map<string, string>();
    for (const t of HELP_TOPICS) {
      for (const p of t.paths) {
        expect(seen.get(p), `${p}: ${seen.get(p)} ve ${t.title}`).toBeUndefined();
        seen.set(p, t.title);
      }
    }
  });

  it("kurum ve öğretmen sayfalarının hepsinin yardımı var", () => {
    // Yalnızca başka adrese yönlendiren eski sayfaların (JSX döndürmeyen) yardımı gerekmez
    const redirectOnly = (r: string) => {
      const src = readFileSync(join(APP, ...r.split("/").filter(Boolean), "page.tsx"), "utf8");
      return /\bredirect\(/.test(src) && !/<[A-Za-z]/.test(src);
    };
    const routes = [...routesUnder(join(APP, "kurum"), "/kurum"), ...routesUnder(join(APP, "ogretmen"), "/ogretmen"), "/kurum", "/ogretmen"].filter((r) => !redirectOnly(r));
    const missing = routes.filter((r) => !HELP_TOPICS.some((t) => t.paths.includes(r)));
    expect(missing).toEqual([]);
  });

  it("ilgili sayfa bağlantıları gerçek sayfalara gider", () => {
    for (const t of HELP_TOPICS) {
      for (const r of t.related ?? []) expect(pageExists(r.href.split(/[?#]/)[0]), `${t.title} → ${r.href}`).toBe(true);
    }
  });

  it("kısa ve işe dönük kalır", () => {
    for (const t of HELP_TOPICS) {
      const where = t.title;
      expect(t.title.trim(), where).not.toBe("");
      expect(t.purpose.length, `${where}: amaç`).toBeLessThanOrEqual(220);
      expect((t.tasks ?? []).length, `${where}: görev sayısı`).toBeLessThanOrEqual(3);
      for (const task of t.tasks ?? []) {
        expect(task.steps.length, `${where} / ${task.title}: adım sayısı`).toBeGreaterThanOrEqual(1);
        expect(task.steps.length, `${where} / ${task.title}: adım sayısı`).toBeLessThanOrEqual(5);
        for (const s of task.steps) expect(s.length, `${where} / ${task.title}: “${s}”`).toBeLessThanOrEqual(200);
      }
      expect((t.faq ?? []).length, `${where}: soru sayısı`).toBeLessThanOrEqual(3);
      expect((t.related ?? []).length, `${where}: ilgili sayfa sayısı`).toBeLessThanOrEqual(4);
    }
  });

  it("videoların dosyası ve kapağı var, süresi doğru yazılmış", () => {
    for (const v of [...Object.values(HELP_VIDEOS), ...Object.values(TYPE_HELP_VIDEOS)]) {
      expect(existsSync(join(VIDEOS, `${v.id}.jpg`)), `${v.id}.jpg`).toBe(true);
      const mp4 = join(VIDEOS, `${v.id}.mp4`);
      expect(existsSync(mp4), `${v.id}.mp4`).toBe(true);
      expect(Math.abs(mp4Seconds(mp4) - v.seconds), `${v.id}: süre`).toBeLessThanOrEqual(1);
    }
    // Her video en az bir sayfanın yardımında
    const used = new Set(HELP_TOPICS.flatMap((t) => videosOf(t).map((v) => v.id)));
    expect(Object.values(HELP_VIDEOS).filter((v) => !used.has(v.id))).toEqual([]);
  });
});
