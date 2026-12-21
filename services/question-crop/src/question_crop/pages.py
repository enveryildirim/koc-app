"""PDF sayfalarını sınıflandırır ve motorun kullandığı `PageData` biçimine çevirir."""

from __future__ import annotations

import re
from collections import defaultdict

import pymupdf

from .engine import Line, PageData

KEY_PAGE_MARK = "CEVAP ANAHTAR"
KEY_LINE_RE = re.compile(r"^\d{1,3}\s*[.)]\s*[A-E]$")
MIN_KEY_LINES = 10          # cevap anahtarı sayfası sayılmak için en az "N. X" satırı
HORIZONTAL_TOL = 0.05       # yatay olmayan (filigran vb.) metin satırları atlanır
FAINT_OPACITY = 0.35        # etkili opaklığı bunun altındaki çizim filigran sayılır
MIN_TEXT_CHARS = 20         # bundan az metinli ve görselli sayfa taranmış sayılır


# Standart Macintosh glif sırası (TrueType 'post' biçim 1): 3..97 = ASCII 0x20..0x7E,
# 98..257 aşağıdaki karakterler (ad: "apple" ve boşluk benzerleri U+FFFD bırakıldı).
MAC_GLYPHS_98 = (
    "ÄÅÇÉÑÖÜáàâäãåçéèêëíìîïñóòôöõúùûü"
    "†°¢£§•¶ß®©™´¨≠ÆØ∞±≤≥¥µ∂∑∏π∫ªºΩæø¿¡¬√ƒ≈∆«»…\u00a0ÀÃÕŒœ–—“”‘’÷◊ÿŸ⁄¤‹›ﬁﬂ‡·‚„‰"
    "ÂÊÁËÈÍÎÏÌÓÔ\ufffdÒÚÛÙıˆ˜¯˘˙˚¸˝˛ˇŁłŠšŽž¦ÐðÝýÞþ−×¹²³½¼¾₣ĞğİŞşĆćČčđ"
)
REPAIR_MIN_SAMPLES = 10     # glif sırası doğrulaması için en az eşlemeli ASCII karakter
REPAIR_AGREE = 0.9          # eşlemeli karakterlerin bu oranı standart sıraya uymalı
REPAIR_HIGH_MAX = 129       # 98..129 (Ä..ü) fontlar arasında sabit; üstü (ı, ’ vb.) sık sapar → U+FFFD


def _mac_glyph(gid: int, high_ok: bool) -> str:
    if 3 <= gid <= 97:
        return chr(gid + 29)
    if high_ok and 98 <= gid <= REPAIR_HIGH_MAX:
        return MAC_GLYPHS_98[gid - 98]
    return "\ufffd"


def glyph_repairs(page: pymupdf.Page) -> dict[tuple[float, float], str]:
    """ToUnicode eşlemesi eksik fontlar (Identity-H, U+FFFD): glif sırası standart Mac
    sırasıysa karakter glif numarasından geri kazanılır. Sıra, fontun eşlemesi sağlam
    karakterleriyle doğrulanır; uymayan fonta dokunulmaz (sahte numara üretmesin).
    Dönüş: karakter başlangıç noktası → onarılmış karakter."""
    trace = page.get_texttrace()
    tot, ok = defaultdict(int), defaultdict(int)
    high_bad, broken = set(), set()
    for sp in trace:
        f = sp["font"]
        for u, g, *_ in sp["chars"]:
            if u == 0xFFFD:
                broken.add(f)
            elif 0x21 <= u <= 0x7E:
                tot[f] += 1
                ok[f] += g == u - 29
            elif 98 <= g < 98 + len(MAC_GLYPHS_98) and MAC_GLYPHS_98[g - 98] != chr(u):
                high_bad.add(f)
    good = {f for f in broken if tot[f] >= REPAIR_MIN_SAMPLES and ok[f] >= REPAIR_AGREE * tot[f]}
    out: dict[tuple[float, float], str] = {}
    for sp in trace:
        if sp["font"] not in good:
            continue
        for u, g, origin, _ in sp["chars"]:
            if u == 0xFFFD:
                out[(round(origin[0], 1), round(origin[1], 1))] = _mac_glyph(g, sp["font"] not in high_bad)
    return out


def page_lines(doc: pymupdf.Document, pno: int) -> list[Line]:
    out: list[Line] = []
    repairs = glyph_repairs(doc[pno])
    if repairs:
        return _repaired_lines(doc, pno, repairs)
    for block in doc[pno].get_text("dict")["blocks"]:
        for ln in block.get("lines", []):
            dx, dy = ln["dir"]
            if abs(dy) > HORIZONTAL_TOL or dx < 0:
                continue
            spans = [s for s in ln["spans"] if s["text"].strip()]
            if not spans:
                continue
            text = re.sub(r"\s+", " ", "".join(s["text"] for s in ln["spans"])).strip()
            out.append(Line(pno, pymupdf.Rect(ln["bbox"]), text, spans[0]["font"], spans[0]["size"],
                            spans[0].get("color")))
    return out


def _repaired_lines(doc: pymupdf.Document, pno: int,
                    repairs: dict[tuple[float, float], str]) -> list[Line]:
    out: list[Line] = []
    for block in doc[pno].get_text("rawdict")["blocks"]:
        for ln in block.get("lines", []):
            dx, dy = ln["dir"]
            if abs(dy) > HORIZONTAL_TOL or dx < 0:
                continue
            chars = []
            for sp in ln["spans"]:
                for c in sp["chars"]:
                    key = (round(c["origin"][0], 1), round(c["origin"][1], 1))
                    chars.append(repairs.get(key, c["c"]))
            text = re.sub(r"\s+", " ", "".join(chars)).strip()
            spans = [sp for sp in ln["spans"] if "".join(c["c"] for c in sp["chars"]).strip()]
            if not text or not spans:
                continue
            out.append(Line(pno, pymupdf.Rect(ln["bbox"]), text, spans[0]["font"], spans[0]["size"],
                            spans[0].get("color")))
    return out


def classify_page(doc: pymupdf.Document, pno: int) -> str:
    """digital / scanned / blank / answer_key."""
    page = doc[pno]
    text = page.get_text().strip()
    if len(text) < MIN_TEXT_CHARS:
        if page.get_images():
            return "scanned"
        return "blank" if not text else "digital"
    if KEY_PAGE_MARK in text.upper():
        key_lines = sum(1 for l in page_lines(doc, pno) if KEY_LINE_RE.match(l.text))
        if key_lines >= MIN_KEY_LINES:
            return "answer_key"
    return "digital"


def _white(c) -> bool:
    return c is None or all(v >= 0.98 for v in c)


def visible_drawings(page: pymupdf.Page) -> tuple[list[pymupdf.Rect], list[pymupdf.Rect]]:
    """Soluk olmayan çizimlerin kutuları. Etkili opaklık = iç içe saydamlık gruplarının ve
    çizimin kendi opaklığının çarpımı; FAINT_OPACITY altındakiler (filigran) atlanır.
    Yalnızca beyazla çizilmiş şekiller beyaz sayfada görünmez: kırpımı büyütmesinler diye ayrı
    listede döner (logo çerçevesi gibi damgaları tanımada işe yarar)."""
    stack: list[tuple[int, float]] = []  # (seviye, o seviyedeki etkili opaklık)
    rects: list[pymupdf.Rect] = []
    hidden: list[pymupdf.Rect] = []
    for it in page.get_drawings(extended=True):
        level = it.get("level", 0)
        while stack and stack[-1][0] >= level:
            stack.pop()
        alpha = stack[-1][1] if stack else 1.0
        kind = it.get("type")
        if kind == "group":
            stack.append((level, alpha * (it.get("opacity") or 1.0)))
        elif kind == "clip":
            stack.append((level, alpha))
        else:
            own = [o for o in (it.get("fill_opacity"), it.get("stroke_opacity")) if o is not None]
            if alpha * (max(own) if own else 1.0) < FAINT_OPACITY:
                continue
            if _white(it.get("fill")) and _white(it.get("color")):
                hidden.append(it["rect"])
                continue
            rects.append(it["rect"])
    return rects, hidden


def digital_page(doc: pymupdf.Document, pno: int) -> PageData:
    page = doc[pno]
    graphics, hidden = visible_drawings(page)
    graphics += [pymupdf.Rect(i["bbox"]) for i in page.get_image_info()]
    return PageData(pno, page.rect, page_lines(doc, pno), graphics, hidden)
