/**
 * Arkalı önlü basımda her birimin (bir öğrencinin karnesi, bir optik form, bir kitapçık) yeni kâğıttan başlaması.
 *
 * CSS'in bu iş için kuralı (`break-before: right`) Chrome'da boş sayfa eklemez. Bu yüzden yazdırmadan hemen önce
 * `data-print-unit` işaretli her birimin kaç sayfa tuttuğu ölçülür, tek sayfada bitenin arkasına boş sayfa konur.
 * Ölçüm birimi geçici olarak sayfa boyunda sütunlara akıtır: tarayıcı sütunu da sayfayı da aynı kurallarla böler
 * (`break-inside: avoid` dahil); iki istisna aşağıda ayrıca ele alınır. Sütunda geçersiz olan `break-inside: avoid-page` ve `break-before: page` birim içinde kullanılmaz.
 */

/** A4'ün 96 dpi genişliği: ekran kırılımları (`sm:` vb.) baskıda bu genişliğe göre çalışır. */
const PAGE_WIDTH_PX = 794;

/** `flow`: 12 mm / 12 mm / 14 mm kenar boşluklu adlandırılmış sayfaya akan belge; diğerleri kenar boşluksuz A4. */
const PAGE_BOX = { full: { width: 210, height: 297 }, flow: { width: 186, height: 271 } };

/** Medya sorgusunu, ekrandayken baskıdaki sonucunu verecek biçimde yazar. Değişmiyorsa aynı metni döndürür. */
export function printMediaText(text: string): string {
  if (/\bnot\s+print\b/.test(text) || (/\bscreen\b/.test(text) && !/\bnot\s+screen\b/.test(text))) return "not all";
  const fixed = (holds: boolean) => (holds ? "(min-width: 0px)" : "(max-width: 0px)");
  const px = (value: string, unit: string) => Number(value) * (unit === "px" ? 1 : 16);
  return text
    .replace(/\bnot\s+screen\b/g, "all")
    .replace(/\bprint\b/g, "all")
    .replace(/\(\s*width\s*(>=|<=|>|<)\s*([\d.]+)(px|rem|em)\s*\)/g, (_, op: string, value: string, unit: string) => {
      const limit = px(value, unit);
      return fixed(op === ">=" ? PAGE_WIDTH_PX >= limit : op === "<=" ? PAGE_WIDTH_PX <= limit : op === ">" ? PAGE_WIDTH_PX > limit : PAGE_WIDTH_PX < limit);
    })
    .replace(/\(\s*(min|max)-width\s*:\s*([\d.]+)(px|rem|em)\s*\)/g, (_, bound: string, value: string, unit: string) =>
      fixed(bound === "min" ? PAGE_WIDTH_PX >= px(value, unit) : PAGE_WIDTH_PX <= px(value, unit)));
}

/** Arkasına boş sayfa gereken birimlerin sırası. Son birimin arkasında kimse olmadığından ona eklenmez. */
export function unitsNeedingBlank(pageCounts: number[]): number[] {
  return pageCounts.flatMap((count, i) => (count % 2 === 1 && i < pageCounts.length - 1 ? [i] : []));
}

/** Baskı stillerini ekranda geçerli kılar; dönen işlev eski hâline getirir. */
function applyPrintStyles(): () => void {
  const changed: [MediaList, string][] = [];
  function walk(rules: CSSRuleList) {
    for (const rule of rules) {
      if (rule instanceof CSSMediaRule) {
        const before = rule.media.mediaText;
        const after = printMediaText(before);
        if (after !== before) {
          changed.push([rule.media, before]);
          rule.media.mediaText = after;
        }
      }
      if ("cssRules" in rule) walk(rule.cssRules as CSSRuleList);
    }
  }
  for (const sheet of document.styleSheets) {
    try {
      walk(sheet.cssRules);
    } catch {
      // Tarayıcı eklentisinin başka kaynaktan stili okunamaz; sayfanın düzenini etkilemez.
    }
  }
  return () => changed.forEach(([media, text]) => { media.mediaText = text; });
}

/**
 * Kaydırılabilir kutular (`overflow-x-auto` tablolar) baskıda satır satır bölünür, sütunda ise bölünmez.
 * Aynı yerden bölünsünler diye ölçüm sırasında kaydırma özellikleri alınır; ölçüleri değişmez.
 */
function scrollBoxStyles(units: HTMLElement[]): [HTMLElement, string][] {
  return units.flatMap((unit) => [...unit.querySelectorAll<HTMLElement>("*")].flatMap((el): [HTMLElement, string][] => {
    if (!(el instanceof HTMLElement)) return [];
    const css = getComputedStyle(el);
    if (!/auto|scroll|hidden/.test(css.overflow)) return [];
    return [[el, `;overflow:clip;${css.display === "block" ? "display:flow-root;" : ""}`
      + `${css.minWidth === "auto" ? "min-width:0;" : ""}${css.minHeight === "auto" ? "min-height:0;" : ""}`]];
  }));
}

/**
 * Bölünen tablonun başlığı baskıda her yeni sayfada tekrarlanır, sütunda tekrarlanmaz. Yeni sütuna geçen ilk satırın
 * önüne başlığın kopyası konur ki altındakiler baskıdaki kadar aşağı kaysın. Eklenen satırları döndürür.
 */
function repeatTableHeads(units: HTMLElement[]): Element[] {
  const added: Element[] = [];
  for (const table of units.flatMap((unit) => [...unit.querySelectorAll("table")])) {
    if (!table.tHead) continue;
    let left = table.tHead.getBoundingClientRect().left;
    for (const row of [...table.tBodies].flatMap((body) => [...body.rows])) {
      const rowLeft = row.getClientRects()[0]?.left ?? left;
      if (rowLeft <= left + 1) continue;
      left = rowLeft;
      [...table.tHead.rows].forEach((headRow, i) => {
        const copy = headRow.cloneNode(true) as HTMLElement;
        if (i === 0) copy.style.breakBefore = "column";
        row.before(copy);
        added.push(copy);
      });
    }
  }
  return added;
}

function countPages(units: HTMLElement[]): number[] {
  const scrollBoxes = scrollBoxStyles(units);
  const touched = [...units, ...scrollBoxes.map(([el]) => el)];
  const styles = touched.map((el) => el.getAttribute("style"));
  scrollBoxes.forEach(([el, css]) => { el.style.cssText += css; });
  units.forEach((unit) => {
    const { width, height } = PAGE_BOX[unit.dataset.printUnit === "flow" ? "flow" : "full"];
    unit.style.cssText += `;position:absolute;left:0;top:0;margin:0;padding:0;min-height:0;max-width:none;overflow:visible;`
      + `width:${width}mm;height:${height}mm;columns:${width}mm auto;column-gap:0;column-fill:auto`;
  });
  const heads = repeatTableHeads(units);
  const counts = units.map((unit) => {
    const box = unit.getBoundingClientRect();
    const starts = [...unit.children].flatMap((child) => [...child.getClientRects()].filter((r) => r.height > 0).map((r) => r.left));
    return Math.max(1, ...starts.map((left) => Math.floor((left - box.left + 1) / box.width) + 1));
  });
  heads.forEach((row) => row.remove());
  touched.forEach((el, i) => (styles[i] === null ? el.removeAttribute("style") : el.setAttribute("style", styles[i])));
  return counts;
}

/** Gereken yerlere boş sayfa ekler; dönen işlev bunları kaldırır. */
export function insertDuplexBlanks(): () => void {
  const restore = applyPrintStyles();
  let units: HTMLElement[];
  let counts: number[];
  try {
    // Bu baskıya girmeyen belgeler (ör. seçilmemiş cevap anahtarı) görünmez; sayılmaz.
    units = [...document.querySelectorAll<HTMLElement>("[data-print-unit]")].filter((unit) => unit.getClientRects().length > 0);
    counts = countPages(units);
  } finally {
    restore();
  }
  const blanks = unitsNeedingBlank(counts).map((i) => {
    const blank = document.createElement("div");
    blank.className = "duplex-blank";
    blank.setAttribute("aria-hidden", "true");
    units[i].after(blank);
    return blank;
  });
  return () => blanks.forEach((blank) => blank.remove());
}
