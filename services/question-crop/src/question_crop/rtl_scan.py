"""Taranmış sağdan sola (Osmanlıca) belgelerde soru numaraları.

Tesseract tek başına duran Arapça-Hint rakamlarını güvenilir okuyamıyor (deneme: 4
numaradan 1'i doğru). Numara okunmaz; konumdan bulunur, sırayla sayılır, şekilden doğrulanır:

1. Aday öbekler: mürekkep maskesinde (koyu ya da pembe; arşivde renksiz taranmış sayfalar
   da var) "rakamlar + solunda tabanda nokta". İki kurucu birleştirilir (nokta tabanlı zincir
   ve grup tabanlı); her biri bazı taramalarda numarayı kaçırıyor.
2. Sütunlar sağdan sola: numaralar sütunun en sağındaki mürekkeptir (asılı girinti). Hiza,
   ardından metin gelen adaylardan seçilir (kenar lekesi elenir), hizadaki adaylar filtresiz
   alınır. Hiza sayfa başına bulunur (eğiklik, tek/çift sayfa kayması).
3. Yürüyüş: adaylar okuma sırasıyla 1, 2, 3 … diye eşlenir. 1–9'dan rakam şablonları kurulur;
   sonraki numaraların her hanesi beklenen şablona en yakın olmalıdır, uymayan aday gürültü
   sayılıp atlanır. Kaçan numara: atlanan aday ilerideki bir numara gibi okunursa, ardışık
   atlama sınırı aşılırsa ya da son numaradan sonra sonraki numara gibi okunan aday varsa
   doğrulama başarısız olur ve numara verilmez (sessiz hata yerine uyarı).
4. Kapak öbekleri için baştan atlanabilir; eşit sonuçta en az atlayan başlangıç seçilir.
"""

from __future__ import annotations

import subprocess
import tempfile
from collections import defaultdict
from pathlib import Path

import numpy as np
import pymupdf

MASK_DPI = 300
_K = 72.0 / MASK_DPI
OSD_DPI = 150
OSD_PAGES = 2               # yazı sistemi tespiti için bakılan taranmış sayfa sayısı
MIN_PIXELS = 4              # bundan küçük pembe bileşen gürültüdür
INK_MAX = 150               # gri düzeyde bundan koyu piksel mürekkeptir
GROUP_V_TOL = 1.0           # gruba katılmak için en kötü dikey örtüşme (pt; negatif = boşluk)
TEXT_GAP = 20.0             # numaranın solunda metnin başlaması gereken aralık (pt)
TEXT_MIN_PIXELS = 40        # o aralıkta en az mürekkep (300 DPI piksel)
DIGIT_W_MAX = 7.0           # tek rakamın en büyük eni (pt); "٣٤" gibi bitişik iki rakam ayrılır
DOT_GAP = 7.0               # nokta ile ilk rakam arasındaki en büyük boşluk (pt)
GROUP_GAP = 6.0             # aynı öbekteki bileşenler arası en büyük yatay boşluk (pt)
DOT_MAX_H = 2.2             # nokta bileşeninin en büyük yüksekliği (pt; "٠" 3.4 pt ve üstü)
DOT_MAX_W = 2.8             # nokta bileşeninin en büyük eni (pt)
DOT_BASE_TOL = 1.5          # nokta tabanının rakam tabanından en fazla yukarıda olabileceği (pt)
TOKEN_H = (5.0, 16.0)       # numara öbeği yüksekliği (pt)
TOKEN_W_MAX = 30.0
OUTER_BAND = 0.03           # sayfanın en dış yan şeridi (kenar/köşe süsü)
MIN_COLUMN_W = 0.40         # iki sütun numara hizası arası en az (sayfa genişliği oranı); arşivde ~0.45
MAX_LEADING_SKIP = 40       # kapakta atlanabilecek baştaki öbek sayısı (yanlış başlangıç zincirleme elenir)
MAX_CONSEC_SKIP = 12        # art arda atlanabilecek gürültü öbeği (süslü başlıklar ~7 öbek üretir)
TAIL_COL_TOL = 0.2          # aynı sütun sayılan x1 farkı (sayfa genişliği oranı)
GUTTER_PAD = 3.0            # sütun sınırı: sol sütun numara hizasının bu kadar sağı (pt)
LOOKAHEAD = 5               # atlanan öbek n+1 … n+5 gibi okunuyorsa n kaçmıştır
READ_MIN = 0.6              # şablonla okumada hane başına en düşük benzerlik
SAME_DIGIT = 0.8            # bu benzerliğin üstündeki yeni şekil mevcut bir rakamın tekrarıdır
EDGE_TOL = 18.0            # sütun numara hizası toleransı (pt; eğiklik ve tek/çift hane farkı)
FEAT_SHAPE = (16, 10)


def is_arabic_scan(doc: pymupdf.Document, pnos: list[int]) -> bool:
    """Tesseract OSD ile taranmış sayfaların yazı sistemi Arap alfabesi mi?"""
    votes = []
    for pno in pnos[:OSD_PAGES]:
        with tempfile.TemporaryDirectory() as tmp:
            img = Path(tmp) / "p.png"
            doc[pno].get_pixmap(dpi=OSD_DPI, colorspace=pymupdf.csGRAY, alpha=False).save(img)
            out = subprocess.run(["tesseract", str(img), "stdout", "-l", "osd", "--psm", "0"],
                                 capture_output=True, text=True).stdout
        votes.append("Script: Arabic" in out)
    return bool(votes) and sum(votes) * 2 > len(votes)


def _ink(page: pymupdf.Page) -> np.ndarray:
    """Mürekkep maskesi: koyu ya da pembe (numaralar renkli basılır; arşivde renksiz
    taranmış sayfalar da var, o yüzden renk tek başına yetmez)."""
    pm = page.get_pixmap(dpi=MASK_DPI, colorspace=pymupdf.csRGB, alpha=False)
    a = np.frombuffer(pm.samples, np.uint8).reshape(pm.height, pm.stride)[:, : pm.width * 3]
    a = a.reshape(pm.height, pm.width, 3).astype(int)
    r, g, b = a[..., 0], a[..., 1], a[..., 2]
    return (a.mean(axis=2) < INK_MAX) | ((r - g > 35) & (b - g > 5) & (r < 250))


def _components(m: np.ndarray) -> list[tuple[int, int, int, int, int]]:
    """8-bitişik bileşenlerin piksel kutuları (x0, y0, x1, y1, piksel sayısı)."""
    H, W = m.shape
    lab = np.zeros((H, W), np.int32)
    parent = [0]

    def find(x: int) -> int:
        while parent[x] != x:
            parent[x] = parent[parent[x]]
            x = parent[x]
        return x

    ys, xs = np.nonzero(m)
    for y, x in zip(ys.tolist(), xs.tolist()):
        nb = [lab[y - 1, x + d] for d in (-1, 0, 1) if y > 0 and 0 <= x + d < W and lab[y - 1, x + d]]
        if x > 0 and lab[y, x - 1]:
            nb.append(lab[y, x - 1])
        if not nb:
            parent.append(len(parent))
            lab[y, x] = len(parent) - 1
        else:
            root = min(find(v) for v in nb)
            lab[y, x] = root
            for v in nb:
                parent[find(v)] = root
    boxes: dict[int, list[int]] = defaultdict(lambda: [10**9, 10**9, -1, -1, 0])
    for y, x in zip(ys.tolist(), xs.tolist()):
        b = boxes[find(lab[y, x])]
        b[0] = min(b[0], x); b[1] = min(b[1], y); b[2] = max(b[2], x); b[3] = max(b[3], y); b[4] += 1
    return [tuple(b) for b in boxes.values() if b[4] >= MIN_PIXELS]


def _tokens(page: pymupdf.Page) -> tuple[list, list]:
    """Numara öbek adayları: (kutu pt, soldan sağa rakam bitmapleri). İki kurucunun birleşimi;
    biri bazı taramalarda, öbürü başkalarında numarayı kaçırıyor. Aynı numaranın iki adayı
    doğrulamada zararsızdır (ikincisi beklenen numaraya uymaz, atlanır)."""
    m = _ink(page)
    comps = [c for c in _components(m)
             if (c[3] - c[1] + 1) * _K <= TOKEN_H[1] and (c[2] - c[0] + 1) * _K <= TOKEN_W_MAX]
    raw = _chain_tokens(m, comps) + _group_tokens(m, comps)
    return [t for t in raw if _text_follows(m, t[0])], raw


def _text_follows(m: np.ndarray, r: pymupdf.Rect) -> bool:
    """Numara satır başıdır: solunda, aynı satırda TEXT_GAP içinde metin mürekkebi olmalı
    (kenar boşluğundaki tarama lekesi ve süs parçaları elenir)."""
    px = lambda v: max(0, int(round(v / _K)))
    band = m[px(r.y0):px(r.y1), px(r.x0 - TEXT_GAP):px(r.x0 - 0.5)]
    return int(band.sum()) >= TEXT_MIN_PIXELS


def _chain_tokens(m: np.ndarray, comp_list: list) -> list[tuple[pymupdf.Rect, list[np.ndarray]]]:
    """Her nokta adayından sağa zincir kurulur: noktanın hemen sağında, tabanı noktayla aynı
    hizada ilk rakam; ardından ona dikeyde örtüşen, aralığı GROUP_GAP'ten küçük rakamlar.
    Küçük parçalar (nokta boyu) rakam sayılmaz: noktalı çerçeve zincire girmez."""
    comps = np.array(comp_list or np.zeros((0, 5)), dtype=float)
    if not len(comps):
        return []
    x0, y0, x1, y1 = (comps[:, i] * _K for i in range(4))
    x1 = x1 + _K; y1 = y1 + _K  # piksel kutusu → pt
    h, w = y1 - y0, x1 - x0
    is_dot = (h <= DOT_MAX_H) & (w <= DOT_MAX_W)
    is_digit = h > DOT_MAX_H
    out = []
    for d in np.nonzero(is_dot)[0]:
        # ilk rakam: noktanın sağında, nokta tabanı rakamın alt kısmında
        first = np.nonzero(is_digit & (x0 >= x1[d] - 0.3) & (x0 - x1[d] <= DOT_GAP)
                           & (y1 >= y1[d] - DOT_BASE_TOL) & (y1 <= y1[d] + DOT_BASE_TOL + 1.0))[0]
        if not len(first):
            continue
        chain = [int(first[np.argmin(x0[first])])]
        while True:
            cx1 = max(x1[i] for i in chain)
            cy0 = min(y0[i] for i in chain); cy1 = max(y1[i] for i in chain)
            ov = np.minimum(y1, cy1) - np.maximum(y0, cy0)
            nxt = np.nonzero(is_digit & (x0 > min(x0[i] for i in chain)) & (x0 - cx1 < GROUP_GAP)
                             & (ov > 0.5 * np.minimum(h, cy1 - cy0)))[0]
            nxt = [int(i) for i in nxt if i not in chain]
            if not nxt:
                break
            chain.append(min(nxt, key=lambda i: x0[i]))
        tx1 = max(x1[i] for i in chain)
        ty0 = min(y0[i] for i in chain); ty1 = max(y1[i] for i in chain)
        if not (TOKEN_H[0] <= ty1 - ty0 <= TOKEN_H[1] and tx1 - x0[d] <= TOKEN_W_MAX):
            continue
        digits: list[list[float]] = []  # x'te örtüşen parçalar tek rakamdır (ör. ٨ iki çizgi)
        for i in sorted(chain, key=lambda i: x0[i]):
            # x'te örtüşen parçalar tek rakamdır (٨ iki çizgi), birleşik en bir rakamı aşmıyorsa
            if digits and x0[i] < digits[-1][1] and max(digits[-1][1], x1[i]) - digits[-1][0] <= DIGIT_W_MAX:
                digits[-1][1] = max(digits[-1][1], x1[i])
            else:
                digits.append([x0[i], x1[i]])
        if len(digits) > 3:
            continue
        px = lambda v: int(round(v / _K))
        out.append((pymupdf.Rect(x0[d], ty0, tx1, ty1),
                    [m[px(ty0):px(ty1), px(a):px(b)] for a, b in digits]))
    return out


def _group_tokens(m: np.ndarray, comp_list: list) -> list[tuple[pymupdf.Rect, list[np.ndarray]]]:
    """Yakın bileşenler gruplanır; grubun sağ ucundan sola rakamlar, ardından tabanda nokta."""
    groups: list[list[tuple]] = []
    boxes: list[list[float]] = []  # grup kutuları (x1, y0, y1), piksel
    for c in sorted(comp_list, key=lambda c: c[0]):
        # yatayda yakın ve dikeyde örtüşen gruplardan en çok örtüşene katılır (nokta rakam
        # tabanının biraz altına düşebilir: GROUP_V_TOL kadar pay)
        best, best_ov = None, -GROUP_V_TOL / _K
        for i, (gx1, gy0, gy1) in enumerate(boxes):
            ov = min(gy1, c[3]) - max(gy0, c[1])
            if ov > best_ov and c[0] - gx1 < GROUP_GAP / _K:
                best, best_ov = i, ov
        if best is None:
            groups.append([c])
            boxes.append([c[2], c[1], c[3]])
        else:
            groups[best].append(c)
            b = boxes[best]
            b[0] = max(b[0], c[2]); b[1] = min(b[1], c[1]); b[2] = max(b[2], c[3])
    small = lambda c: (c[3] - c[1] + 1) * _K <= DOT_MAX_H and (c[2] - c[0] + 1) * _K <= DOT_MAX_W
    out = []
    for g in groups:
        right, dot = [], None
        for c in sorted(g, key=lambda c: c[2], reverse=True):
            if small(c) and not right:
                continue  # rakamların sağındaki noktalar (noktalı çerçeve) atlanır
            if small(c) and c[3] >= max(x[3] for x in right) - DOT_BASE_TOL / _K:
                dot = c
                break
            right.append(c)
        if dot is None or any(c[0] < dot[2] for c in right):
            continue
        y0 = min(c[1] for c in right); y1 = max(c[3] for c in right); x1 = max(c[2] for c in right)
        if not (TOKEN_H[0] <= (y1 - y0 + 1) * _K <= TOKEN_H[1] and (x1 - dot[0] + 1) * _K <= TOKEN_W_MAX):
            continue
        digits: list[list[int]] = []
        for c in sorted(right, key=lambda c: c[0]):
            if digits and c[0] <= digits[-1][2] and (max(digits[-1][2], c[2]) - digits[-1][0] + 1) * _K <= DIGIT_W_MAX:
                digits[-1][2] = max(digits[-1][2], c[2])
            else:
                digits.append([c[0], c[1], c[2], c[3]])
        if len(digits) > 3:
            continue
        out.append((pymupdf.Rect(dot[0] * _K, y0 * _K, (x1 + 1) * _K, (y1 + 1) * _K),
                    [m[y0:y1 + 1, d[0]:d[2] + 1] for d in digits]))
    return out


def _feature(bm: np.ndarray) -> np.ndarray:
    h, w = bm.shape
    ys = (np.arange(FEAT_SHAPE[0]) * h / FEAT_SHAPE[0]).astype(int)
    xs = (np.arange(FEAT_SHAPE[1]) * w / FEAT_SHAPE[1]).astype(int)
    f = np.append(bm[np.ix_(ys, xs)].astype(float).ravel(), w / h * 4)
    return (f - f.mean()) / (f.std() + 1e-9)


def colored_numbers(doc: pymupdf.Document, pnos: list[int]) -> tuple[list[tuple[int, pymupdf.Rect, int]], str | None]:
    """(sayfa, kutu, numara) listesi ve doğrulama geçmezse nedeni."""
    ordered = []
    raw_by_page: dict[int, list] = {}
    for p in pnos:
        toks, raw_by_page[p] = _tokens(doc[p])
        w = doc[p].rect.width
        # Sütunlar sağdan sola: numaralar sütunun en sağındaki mürekkeptir (asılı girinti); şık
        # etiketleri gibi daha kalabalık hizalar soldadır. Sütun, en sağdaki hizadan itibaren
        # bir sütun genişliği kadar sürer; kalanlardan sonraki sütunun hizası aranır. (Sayfa
        # ortasıyla bölmek kayan taramalarda numarayı yanlış sütuna atar.) Sayfanın dış
        # şeridi (kenar süsü) sayılmaz.
        # Hiza, ardından metin gelen (satır başı) adaylardan seçilir: kenar boşluğundaki leke
        # hiza sayılmaz. Hizadaki adaylar ise filtresiz alınır: numaradan sonra satırın sağı
        # boş kalabilir (ör. ilk satır kutulu Latin harfli metin).
        inner = lambda ts: [t for t in ts if t[0].x1 <= w * (1 - OUTER_BAND)]
        rest, raw_rest = inner(toks), inner(raw_by_page[p])
        while rest:
            edge = max(t[0].x1 for t in rest)
            ordered += [(p, t) for t in sorted(raw_rest, key=lambda t: t[0].y0) if abs(edge - t[0].x1) <= EDGE_TOL]
            rest = [t for t in rest if t[0].x1 < edge - w * MIN_COLUMN_W]
            raw_rest = [t for t in raw_rest if t[0].x1 < edge - w * MIN_COLUMN_W]
    if not ordered:
        return [], "soru numarası öbeği bulunamadı"
    # Baştaki kapak öbekleri atlanabilir. Eşit sonuçta daha az öbek atlayan seçilir: kapaktaki
    # "١"e benzeyen bir çizgi 1 sayılırsa gerçek "١" tekrar diye atlanır (sessiz hata).
    best: tuple | None = None
    tried: list[tuple[int, str]] = []
    for start in range(min(MAX_LEADING_SKIP, len(ordered)) + 1):
        got, skipped, why, templates = _walk(ordered[start:])
        if why is None:
            why = _tail_check(doc, got, raw_by_page, templates)
        if why is None:
            key = (len(got), -(skipped + start))
            if best is None or key > best[0]:
                best = (key, got)
        if why is not None:
            tried.append((len(got), why))
    if best is None:
        return [], max(tried)[1]  # en uzağa giden denemenin nedeni
    return best[1], None


def _tail_check(doc, got, raw_by_page, templates) -> str | None:
    """Son kabul edilen numaradan sonra, filtrelenmemiş adaylardan biri sonraki numaralar gibi
    okunuyorsa son numara(lar) kaçmıştır (yürüyüşte kayma yaratmadığı için görülmez)."""
    lp, lr, ln = got[-1]
    w = doc[lp].rect.width
    for p, toks in raw_by_page.items():
        if p < lp:
            continue
        for r, digits in toks:
            if p == lp:
                same_col = abs(r.x1 - lr.x1) <= w * TAIL_COL_TOL
                if not (same_col and r.y0 > lr.y1 or r.x1 < lr.x1 - w * TAIL_COL_TOL):
                    continue
            if any(bm.size == 0 for bm in digits):
                continue
            seen = _reads_as([_feature(bm) for bm in digits], templates)
            if seen is not None and ln < int(seen) <= ln + LOOKAHEAD:
                return f"s{p + 1}: son numaradan ({ln}) sonra {seen} gibi okunan öbek var; numara kaçmış olabilir"
    return None


def _reads_as(fs: list[np.ndarray], templates: dict[str, np.ndarray]) -> str | None:
    """Şablonlarla okunan sayı; bir hanenin şablonu yoksa ya da benzerlik zayıfsa None."""
    out = ""
    for f in fs:
        if not templates:
            return None
        k = max(templates, key=lambda k: float(np.dot(f, templates[k])))
        if float(np.dot(f, templates[k])) / len(f) < READ_MIN:
            return None
        out += k
    return out


def _walk(cands: list) -> tuple[list[tuple[int, pymupdf.Rect, int]], int, str | None, dict]:
    """Öbekleri sırayla 1, 2, 3 … diye eşler; gürültü öbeklerini atlar, eksik numarayı yakalar.

    1–9 şablonları ilk tek haneli öbeklerden kurulur: zaten var olan bir rakama çok benzeyen
    öbek (aynı rakamın tekrarı) gürültüdür. Şablonu olan haneler beklenen rakama en yakın
    olmalıdır; uymayan öbek gürültü sayılıp atlanır. Kaçan numara iki yolla yakalanır:
    - atlanan öbek şablonlara göre ilerideki bir numara gibi okunuyorsa (n+1 … n+5);
    - ardışık atlama sınırı aşılırsa (1–9 arasında kayma bütün şablonları bozar ve
      sonraki numaraların hiçbiri uymaz)."""
    templates: dict[str, np.ndarray] = {}
    out: list[tuple[int, pymupdf.Rect, int]] = []
    skipped = run = 0
    for p, (rect, digits) in cands:
        n = len(out) + 1
        exp = str(n)
        if any(bm.size == 0 for bm in digits):
            continue
        fs = [_feature(bm) for bm in digits]
        ok = len(exp) == len(fs)
        if ok:
            for ch, f in zip(exp, fs):
                if ch in templates:
                    near = max(templates, key=lambda k: float(np.dot(f, templates[k])))
                    ok = ok and near == ch
                elif templates:  # yeni rakam: mevcut bir rakamın kopyası olmamalı
                    ok = ok and max(float(np.dot(f, t)) / len(f) for t in templates.values()) < SAME_DIGIT
        if not ok:
            seen = _reads_as(fs, templates)
            if seen is not None and n < int(seen) <= n + LOOKAHEAD:
                return out, skipped, f"s{p + 1}: {n}. numara bulunamadı ({seen} görüldü)", templates
            skipped += 1
            run += 1
            if run > MAX_CONSEC_SKIP:
                return out, skipped, f"s{p + 1}: {n}. numara bulunamadı ya da rakam şekli sırayla uyuşmuyor", templates
            continue
        run = 0
        for ch, f in zip(exp, fs):
            templates.setdefault(ch, f)
        out.append((p, rect, n))
    if len(out) < 10:
        return out, skipped, "rakam doğrulaması için yeterli numara yok (< 10)", templates
    return out, skipped, None, templates


def column_cuts(doc: pymupdf.Document, nums: list[tuple[int, pymupdf.Rect, int]]) -> dict[int, tuple[float, ...]]:
    """Sayfa başına sütun sınırları (pt): en sağdaki dışındaki her sütunun numara hizasının
    biraz sağı (numara sütunun en sağındaki mürekkeptir). Sayfada sol sütunun numarası yoksa
    belge genelindeki sütun aralığından kestirilir."""
    edges: dict[int, list[float]] = {}
    for p in sorted({p for p, _, _ in nums}):
        w = doc[p].rect.width
        xs = sorted((r.x1 for q, r, _ in nums if q == p), reverse=True)
        cols: list[list[float]] = []
        for x in xs:
            if cols and cols[-1][-1] - x <= w * TAIL_COL_TOL:
                cols[-1].append(x)
            else:
                cols.append([x])
        edges[p] = [max(c) for c in cols]
    dists = sorted(e[0] - e[1] for e in edges.values() if len(e) >= 2)
    gap = dists[len(dists) // 2] if dists else None
    out: dict[int, tuple[float, ...]] = {}
    for p, e in edges.items():
        lefts = e[1:] if len(e) >= 2 else ([e[0] - gap] if gap else [])
        out[p] = tuple(x + GUTTER_PAD for x in lefts)
    return out
