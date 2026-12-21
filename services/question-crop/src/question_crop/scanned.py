"""Taranmış (metin katmanı olmayan) sayfaları OCR ile `PageData` biçimine çevirir.

- Metin satırları: Tesseract TSV çıktısındaki kelimeler satırlara gruplanır. Yazı tipi
  bilgisi olmadığından tüm satırlar tek "ocr" stilindedir; soru numarası seçimini motor,
  numara dizisinin ardışıklığına göre yapar.
- Grafikler: sayfa kaba bir ızgaraya bölünür; mürekkep içeren hücreler bitişiklik ile
  bloklara gruplanır. Şekil, tablo ve OCR'ın okuyamadığı yazılar (ör. Arapça) böylece
  bölgeye dahil olur.

Koordinatlar sayfa (döndürülmüş) koordinatında, PDF noktası cinsindendir.
"""

from __future__ import annotations

import re
import shutil
import subprocess
import tempfile
from concurrent.futures import ThreadPoolExecutor
from collections import defaultdict
from pathlib import Path

import numpy as np
import pymupdf

from .engine import COLUMN_GAP, MIN_COLUMN_ANCHORS, QNUM_RE, Line, PageData, _cluster

OCR_DPI = 200               # OCR çözünürlüğü (soru numarası için yeterli, sayfa başına ~0.5 sn)
OCR_LANG = "tur"
WORD_MAX_ASPECT = 3.0       # OCR kelimesi: genişlik ≤ bu × yükseklik × karakter sayısı
OCR_MIN_CONF = 30.0         # bu güvenin altındaki kelimeler atlanır
INK_THRESHOLD = 160         # gri düzeyde bundan koyu piksel mürekkeptir
CELL_PT = 4.0               # mürekkep ızgarası hücre boyu (pt)
CELL_MIN_INK = 0.01         # hücrenin mürekkepli sayılması için en az mürekkep oranı
BLANK_INK_RATIO = 0.002     # sayfa mürekkep oranı bunun altındaysa boş sayfa
MAX_NUMBER_GAP = 3          # sonda kesin numara yoksa adayın önceki numaradan en fazla farkı
OCR_WORKERS = 8             # paralel Tesseract süreci
NUMBER_OCR_DPI = 300        # numara alanının hedefli yeniden okunma çözünürlüğü
NUMBER_SPAN_TOL = 8.0       # satırın numara kenarında sayılması için x toleransı (pt)
NUMBER_BOX_WIDTH = 3.2      # yeniden okunan alanın genişliği (satır yüksekliği cinsinden)
NUMBER_SEARCH_RIGHT = 30.0  # numarası okunamamış satır, kenarın bu kadar sağında başlayabilir (pt)
PARAGRAPH_GAP = 0.8         # üstündeki boşluk ≥ bu × satır yüksekliği ise satır paragraf başıdır
NUMBER_TOKEN_RE = re.compile(r"^(\d{1,3})(?:[.)]|$)")  # "20.1." → 20, "35" → 35
STRIP_EXTRA = 14.0          # numara şeridi: kenar aralığının sağına eklenen genişlik (pt)
STRIP_MIN_H, STRIP_MAX_H = 5.0, 16.0  # şeritte numara sayılacak mürekkep öbeği yüksekliği (pt)
STRIP_GAP = 3.0             # şeritte öbekleri ayıran en küçük boşluk (pt)
GLUED_NUMBER_RE = re.compile(r"^(\d{1,3}[.)])(?=[^\s\d.])")  # "17.Necâset" → "17. Necâset"


def tesseract_available() -> bool:
    return shutil.which("tesseract") is not None


def _gray(page: pymupdf.Page, dpi: int) -> np.ndarray:
    pm = page.get_pixmap(dpi=dpi, colorspace=pymupdf.csGRAY, alpha=False)
    return np.frombuffer(pm.samples, np.uint8).reshape(pm.height, pm.stride)[:, : pm.width]


def is_blank(page: pymupdf.Page) -> bool:
    return float((_gray(page, 50) < INK_THRESHOLD).mean()) < BLANK_INK_RATIO


def _ocr_lines(page: pymupdf.Page, pno: int, lang: str = OCR_LANG, cuts: tuple[float, ...] = ()) -> list[Line]:
    scale = 72.0 / OCR_DPI
    with tempfile.TemporaryDirectory() as tmp:
        img = Path(tmp) / "page.png"
        page.get_pixmap(dpi=OCR_DPI, colorspace=pymupdf.csGRAY, alpha=False).save(img)
        out = subprocess.run(
            ["tesseract", str(img), "stdout", "-l", lang, "--psm", "3", "tsv"],
            capture_output=True, text=True, check=True,
        ).stdout
    words: dict[tuple[int, int, int], list[tuple[int, int, int, int, str]]] = defaultdict(list)
    for row in out.splitlines()[1:]:
        f = row.split("\t")
        if len(f) < 12 or not f[11].strip() or float(f[10]) < OCR_MIN_CONF:
            continue
        key = (int(f[2]), int(f[3]), int(f[4]))  # blok, paragraf, satır
        wd, ht, txt = int(f[8]), int(f[9]), f[11].strip()
        if wd > WORD_MAX_ASPECT * ht * len(txt):
            continue  # karakter sayısına göre olanaksız genişlik: süs çizgisi vb. sahte kelime
        words[key].append((int(f[6]), int(f[7]), wd, ht, txt))
    # Tesseract iki sütunun aynı hizadaki satırlarını tek satır yapabilir: bilinen sütun
    # sınırlarında (cuts, pt) satır bölünür.
    cut_px = sorted(c / scale for c in cuts)
    groups: list[list[tuple[int, int, int, int, str]]] = []
    for ws in words.values():
        ws.sort()
        part = [ws[0]]
        for a, b in zip(ws, ws[1:]):
            if any(a[0] + a[2] / 2 < c <= b[0] + b[2] / 2 for c in cut_px):
                groups.append(part)
                part = []
            part.append(b)
        groups.append(part)
    lines: list[Line] = []
    for ws in groups:
        # Baştaki yalnızca noktalama kelimeleri (ör. sütun ayıracından ":" / "|") atılır.
        while len(ws) > 1 and not any(c.isalnum() for c in ws[0][4]):
            ws.pop(0)
        x0 = min(w[0] for w in ws); y0 = min(w[1] for w in ws)
        x1 = max(w[0] + w[2] for w in ws); y1 = max(w[1] + w[3] for w in ws)
        text = GLUED_NUMBER_RE.sub(r"\1 ", " ".join(w[4] for w in ws))
        rect = pymupdf.Rect(x0 * scale, y0 * scale, x1 * scale, y1 * scale)
        # Stil: OCR'da yazı tipi yok; tek stil. Boyut sabit tutulur ki stil grupları bölünmesin.
        lines.append(Line(pno, rect, text, "ocr", 10.0))
    return lines


def _ink_blocks(page: pymupdf.Page) -> list[pymupdf.Rect]:
    """Mürekkep hücrelerini 8-bitişiklikle bloklara gruplar."""
    dpi = 72.0
    g = _gray(page, int(dpi))
    cell = max(1, int(round(CELL_PT * dpi / 72.0)))
    h, w = g.shape[0] // cell, g.shape[1] // cell
    ink = (g[: h * cell, : w * cell] < INK_THRESHOLD).reshape(h, cell, w, cell).mean(axis=(1, 3)) >= CELL_MIN_INK
    seen = np.zeros_like(ink)
    rects: list[pymupdf.Rect] = []
    for sy, sx in zip(*np.nonzero(ink)):
        if seen[sy, sx]:
            continue
        stack = [(sy, sx)]
        seen[sy, sx] = True
        ys, xs = [sy], [sx]
        while stack:
            y, x = stack.pop()
            for ny in (y - 1, y, y + 1):
                for nx in (x - 1, x, x + 1):
                    if 0 <= ny < h and 0 <= nx < w and ink[ny, nx] and not seen[ny, nx]:
                        seen[ny, nx] = True
                        stack.append((ny, nx))
                        ys.append(ny)
                        xs.append(nx)
        k = cell * 72.0 / dpi
        rects.append(pymupdf.Rect(min(xs) * k, min(ys) * k, (max(xs) + 1) * k, (max(ys) + 1) * k))
    return rects


def scanned_page(doc: pymupdf.Document, pno: int, lang: str = OCR_LANG,
                 cuts: tuple[float, ...] = ()) -> PageData:
    page = doc[pno]
    return PageData(pno, page.rect, _ocr_lines(page, pno, lang, cuts), _ink_blocks(page), scanned=True)


def _ocr_number(page: pymupdf.Page, rect: pymupdf.Rect) -> str:
    """Küçük alanı yalnızca rakam/nokta okuyacak şekilde tek satır olarak okur."""
    with tempfile.TemporaryDirectory() as tmp:
        img = Path(tmp) / "num.png"
        page.get_pixmap(clip=rect, dpi=NUMBER_OCR_DPI, colorspace=pymupdf.csGRAY, alpha=False).save(img)
        out = subprocess.run(
            ["tesseract", str(img), "stdout", "-l", "eng", "--psm", "7",
             "-c", "tessedit_char_whitelist=0123456789.)"],
            capture_output=True, text=True,
        ).stdout
    return out.strip().split(" ")[0] if out.strip() else ""


def _strip_blobs(page: pymupdf.Page, x0: float, x1: float) -> list[pymupdf.Rect]:
    """Dar dikey şeritteki mürekkep öbekleri (satır profili ile)."""
    dpi = 150
    rect = pymupdf.Rect(max(0, x0), page.rect.y0, x1, page.rect.y1)
    pm = page.get_pixmap(clip=rect, dpi=dpi, colorspace=pymupdf.csGRAY, alpha=False)
    g = np.frombuffer(pm.samples, np.uint8).reshape(pm.height, pm.stride)[:, : pm.width]
    rows = (g < INK_THRESHOLD).any(axis=1)
    k = 72.0 / dpi
    blobs, start, gap = [], None, 0
    for y, ink in enumerate(list(rows) + [False] * int(STRIP_GAP / k + 1)):
        if ink:
            if start is None:
                start = y
            gap, end = 0, y
        elif start is not None:
            gap += 1
            if gap * k >= STRIP_GAP:
                h = (end - start + 1) * k
                if STRIP_MIN_H <= h <= STRIP_MAX_H:
                    blobs.append(pymupdf.Rect(rect.x0, rect.y0 + start * k - 1, rect.x1, rect.y0 + (end + 1) * k + 1))
                start = None
    return blobs


def _paragraph_start(lines: list[Line], line: Line, span: tuple[float, float]) -> bool:
    """Satırın üstünde, aynı sütun şeridinde PARAGRAPH_GAP'ten büyük boşluk var mı?"""
    lo = span[0] - NUMBER_SPAN_TOL
    hi = span[1] + NUMBER_SEARCH_RIGHT + 200
    above = [o.rect.y1 for o in lines
             if o is not line and o.rect.y1 <= line.rect.y0 + 1 and lo <= o.rect.x0 <= hi]
    return not above or line.rect.y0 - max(above) >= PARAGRAPH_GAP * line.rect.height


def recover_numbers(doc: pymupdf.Document, pages: list[PageData]) -> int:
    """Numara kenarındaki OCR satırlarının numarasını hedefli olarak yeniden okur ve
    yalnızca numara dizisine oturanları kabul eder.

    1. Kesin okunan numaralardan sütunların numara kenarı (x aralığı) çıkarılır.
    2. Aday satırlar: kenarda başlayanlar ve kenarın biraz sağında başlayan paragraf başları.
       Adayın baş kısmı yalnızca rakam okuyacak şekilde yeniden OCR'lanır (paralel).
    3. Okuma sırasında dizide yürünür: aday numara, önceki numaranın tam bir fazlasıysa
       (ya da ardından 2 gelen yeni bir 1 ise) kabul edilir. "Yalnızca rakam" okuması "I."
       gibi işaretleri "1." yapabildiğinden diziye oturmayan aday atılır; kesin okunmuş ama
       oturmayan numara olduğu gibi kalır ve doğrulama onu incelemeye gönderir.
    Düzeltilen satır sayısını döndürür."""
    ocr_pages = [pd for pd in pages if pd.lines and pd.lines[0].font == "ocr"]
    sure = [l for pd in ocr_pages for l in pd.lines if QNUM_RE.match(l.text)]
    spans = sorted((min(c), max(c)) for c in _cluster([l.rect.x0 for l in sure], COLUMN_GAP)
                   if len(c) >= MIN_COLUMN_ANCHORS)
    if not spans:
        return 0

    jobs: list[tuple[PageData, int, int, pymupdf.Rect]] = []  # (sayfa, satır, sütun, kutu)
    for pd in ocr_pages:
        for i, l in enumerate(pd.lines):
            col = next((k for k, sp in enumerate(spans)
                        if sp[0] - NUMBER_SPAN_TOL <= l.rect.x0 <= sp[1] + NUMBER_SPAN_TOL), None)
            if col is None:
                col = next((k for k, sp in enumerate(spans)
                            if sp[1] < l.rect.x0 <= sp[1] + NUMBER_SEARCH_RIGHT), None)
                if col is None or not _paragraph_start(pd.lines, l, spans[col]):
                    continue
            h = l.rect.height
            x0 = min(l.rect.x0, spans[col][0]) - 2
            jobs.append((pd, i, col, pymupdf.Rect(x0, l.rect.y0 - 2, x0 + NUMBER_BOX_WIDTH * h, l.rect.y1 + 2)))
    # OCR'ın satır vermediği ya da satır kutusunun yanlış okunduğu numaralar (ör. Arapça
    # metinle başlayan satır): numara şeridindeki dar mürekkep öbekleri ek aday olur. Aynı
    # numaranın ikinci okuması dizi kontrolünde elenir.
    for pd in ocr_pages:
        for col, sp in enumerate(spans):
            for box in _strip_blobs(doc[pd.pno], sp[0] - 3, sp[1] + STRIP_EXTRA):
                pd.lines.append(Line(pd.pno, box, "", "ocr", 10.0))
                jobs.append((pd, len(pd.lines) - 1, col, box))
    for pd in ocr_pages:  # kesin numaralar da sıraya girer (aday olmasalar bile)
        for i, l in enumerate(pd.lines):
            if QNUM_RE.match(l.text) and not any(j[0] is pd and j[1] == i for j in jobs):
                col = min(range(len(spans)), key=lambda k: abs(spans[k][0] - l.rect.x0))
                jobs.append((pd, i, col, None))

    def read(job):
        pd, _, _, box = job
        return _ocr_number(doc[pd.pno], box) if box is not None else ""

    with ThreadPoolExecutor(max_workers=OCR_WORKERS) as ex:
        tokens = list(ex.map(read, jobs))

    entries = []  # okuma sırası: sayfa, sütun, y
    for (pd, i, col, _), tok in zip(jobs, tokens):
        l = pd.lines[i]
        sure_n = int(QNUM_RE.match(l.text).group(1)) if QNUM_RE.match(l.text) else None
        m = NUMBER_TOKEN_RE.match(tok)
        cand_n = int(m.group(1)) if m else None
        if sure_n is None and cand_n is None:
            continue
        entries.append(((pd.pno, col, l.rect.y0), pd, i, sure_n, cand_n))
    entries.sort(key=lambda e: e[0])

    def vhit(a: Line, b: Line) -> bool:
        return min(a.rect.y1, b.rect.y1) - max(a.rect.y0, b.rect.y0) > 0

    # Kesin numarayla aynı yerdeki şerit adayı aynı numaranın kopyasıdır.
    sure_at = [(e[1].pno, e[0][1], e[1].lines[e[2]]) for e in entries if e[3] is not None]
    entries = [e for e in entries if e[1].lines[e[2]].text or not any(
        pno == e[1].pno and col == e[0][1] and vhit(l, e[1].lines[e[2]]) for pno, col, l in sure_at)]

    # Her konumdan sonraki ilk kesin numara (adayın üst sınırı).
    next_sure: list[int | None] = [None] * len(entries)
    upcoming = None
    for k in range(len(entries) - 1, -1, -1):
        next_sure[k] = upcoming
        if entries[k][3] is not None:
            upcoming = entries[k][3]

    fixed, last = 0, 0
    taken: list[tuple[int, int, Line]] = []  # kabul edilen numara kutuları
    for k, ((_, col, _), pd, i, sure_n, cand_n) in enumerate(entries):
        here = pd.lines[i]
        if sure_n is None and any(pno == pd.pno and c == col and vhit(l, here) for pno, c, l in taken):
            continue  # aynı yerde zaten bir numara kabul edildi
        opts = [n for n in (sure_n, cand_n) if n is not None]
        nxt = entries[k + 1] if k + 1 < len(entries) else None
        next_is_2 = nxt is not None and 2 in (nxt[3], nxt[4])
        upper = next_sure[k]
        pick = next((n for n in opts if n == last + 1), None)
        if pick is None and cand_n is not None and last < cand_n and (
                upper is None and cand_n <= last + MAX_NUMBER_GAP or upper is not None and cand_n < upper):
            pick = cand_n  # önceki numara ile sonraki kesin numara arasında
        if pick is None and 1 in opts and next_is_2:
            pick = 1
        if pick is None:
            if sure_n is not None:
                last = sure_n  # kesin ama diziye oturmayan: olduğu gibi kalır
            continue
        last = pick
        taken.append((pd.pno, col, here))
        if pick != sure_n:
            l = pd.lines[i]
            if not l.text:  # şeritten gelen aday: yalnızca numara satırı
                pd.lines[i] = Line(l.page, l.rect, f"{pick}.", l.font, l.size)
                fixed += 1
                continue
            head, _, rest = l.text.partition(" ")
            # İlk kelime numaranın bozuk okunmuş hâliyse (kısa, harf değil) atılır.
            rest = rest if len(head) <= 4 and not head.isalpha() else l.text
            pd.lines[i] = Line(l.page, l.rect, f"{pick}. {rest}".strip(), l.font, l.size)
            fixed += 1
    for pd in ocr_pages:  # kabul edilmeyen şerit adayları
        pd.lines[:] = [l for l in pd.lines if l.text]
    return fixed
