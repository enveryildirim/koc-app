/**
 * Kitapçık sayfalama algoritması (saf, React/DOM'dan bağımsız).
 * Ölçülmüş soru ve bölüm başlığı yüksekliklerini sabit A4 sayfa ve sütun çerçevelerine yerleştirir.
 * Ekrandaki önizleme ve yazıcı çıktısı birebir aynı sayfaları kullanır.
 */

export type LayoutItem = {
  id: string;
  kind: "section" | "question";
  heightPx: number;
  sectionIndex: number;
};

export type BookletPage = {
  hasHeader: boolean;
  columns: LayoutItem[][];
};

export type PaginateResult = {
  pages: BookletPage[];
  orphanQuestionCount: number;
  lastPageFill: number;
  suggestFit: boolean;
};

export function paginateBooklet(input: {
  /** Sayfa içi net kullanılabilir yükseklik (üst/alt kenar boşluğu ve sayfa numarası hariç) */
  pageHeightPx: number;
  /** İlk sayfadaki kitapçık başlığının (ve varsa başlık sözünün) yüksekliği */
  firstPageHeaderPx: number;
  /** Sütun sayısı (1 veya 2) */
  cols: 1 | 2;
  /** İlk bölüm dışındaki bölümler yeni sayfadan mı başlasın */
  sectionBreaks: boolean;
  /** Aynı sütundaki öğeler arasındaki boşluk (px) */
  itemGapPx: number;
  items: LayoutItem[];
}): PaginateResult {
  const { pageHeightPx, firstPageHeaderPx, cols, sectionBreaks, itemGapPx, items } = input;
  const minColH = Math.max(80, pageHeightPx);
  const firstColH = Math.max(80, pageHeightPx - firstPageHeaderPx);

  const emptyCols = (): LayoutItem[][] => Array.from({ length: cols }, () => []);
  const pages: BookletPage[] = [{ hasHeader: true, columns: emptyCols() }];

  let pageIdx = 0;
  let colIdx = 0;
  let usedH = 0;

  const colLimit = (p: number) => (p === 0 ? firstColH : minColH);

  function nextColumn() {
    if (colIdx + 1 < cols) {
      colIdx++;
      usedH = 0;
    } else {
      pages.push({ hasHeader: false, columns: emptyCols() });
      pageIdx++;
      colIdx = 0;
      usedH = 0;
    }
  }

  function nextPage() {
    const cur = pages[pageIdx];
    const isEmpty = cur.columns.every((c) => c.length === 0);
    if (isEmpty) return;
    pages.push({ hasHeader: false, columns: emptyCols() });
    pageIdx++;
    colIdx = 0;
    usedH = 0;
  }

  for (let i = 0; i < items.length; i++) {
    const item = items[i];
    if (item.kind === "section" && sectionBreaks && item.sectionIndex > 0) {
      nextPage();
    }

    const col = pages[pageIdx].columns[colIdx];
    const gap = col.length > 0 ? itemGapPx : 0;
    const limit = colLimit(pageIdx);

    // Bölüm başlığı sütun dibinde tek başına kalmasın: hemen arkasındaki ilk soruyla birlikte sığıyor mu bak.
    const nextItem = item.kind === "section" ? items[i + 1] : undefined;
    const needed =
      item.kind === "section" && nextItem && nextItem.kind === "question"
        ? gap + item.heightPx + itemGapPx + nextItem.heightPx
        : gap + item.heightPx;

    if (col.length > 0 && usedH + needed > limit) {
      nextColumn();
    }

    const targetCol = pages[pageIdx].columns[colIdx];
    const targetGap = targetCol.length > 0 ? itemGapPx : 0;
    targetCol.push(item);
    usedH += targetGap + item.heightPx;
  }

  const last = pages[pages.length - 1];
  const lastLimit = colLimit(pages.length - 1);
  let orphanQuestionCount = 0;
  let lastUsedTotal = 0;
  for (const c of last.columns) {
    let colH = 0;
    c.forEach((it, idx) => {
      if (it.kind === "question") orphanQuestionCount++;
      colH += (idx > 0 ? itemGapPx : 0) + it.heightPx;
    });
    lastUsedTotal += Math.min(colH, lastLimit);
  }
  const lastCapacity = lastLimit * cols;
  const lastPageFill = lastCapacity > 0 ? lastUsedTotal / lastCapacity : 1;
  const suggestFit = pages.length > 1 && orphanQuestionCount > 0 && orphanQuestionCount <= 3 && lastPageFill < 0.45;

  return { pages, orphanQuestionCount, lastPageFill, suggestFit };
}
