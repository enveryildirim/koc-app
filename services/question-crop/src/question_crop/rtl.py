"""Sağdan sola (Osmanlıca/Arapça) belgeler.

Motor soldan sağa düzen varsayar (numara sütunun sol kenarında, sütunlar soldan sağa).
Sağdan sola belgede sayfa koordinatları yatayda aynalanır, aynı motor çalışır, bulunan
kutular geri aynalanır. Metin tarafında yalnızca numara satırı normalleştirilir.
"""

from __future__ import annotations

import re
import unicodedata
from dataclasses import replace

import pymupdf

from .engine import DocumentResult, PageData

RTL_MIN_RATIO = 0.5  # harflerin bu oranı Arap alfabesindeyse belge sağdan soladır
ARABIC_LETTER = re.compile(r"[\u0621-\u064A\u0671-\u06D3\u06FA-\u06FF]")
LATIN_LETTER = re.compile(r"[A-Za-zÇĞİÖŞÜçğıöşü]")
# Bidi ayrıştırmasında numara satırın sonuna, nokta başına düşebilir: ". metin 2" → "2. metin"
TRAILING_NUMBER_RE = re.compile(r"^[.)]\s*(.*\S)\s+(\d{1,3})$")


def is_rtl(pages: list[PageData]) -> bool:
    text = "".join(l.text for pd in pages for l in pd.lines)
    ar = len(ARABIC_LETTER.findall(text))
    la = len(LATIN_LETTER.findall(text))
    return ar > 0 and ar / (ar + la) >= RTL_MIN_RATIO


def _mirror(r: pymupdf.Rect, width: float) -> pymupdf.Rect:
    return pymupdf.Rect(width - r.x1, r.y0, width - r.x0, r.y1)


def normalize_number(text: str) -> str:
    m = TRAILING_NUMBER_RE.match(text)
    return f"{m.group(2)}. {m.group(1)}" if m else text


NUMBER_PUNCT = ".)"


def _key(rect) -> tuple[int, int, int, int]:
    return tuple(round(v) for v in rect)


def visual_numbers(doc: pymupdf.Document, pno: int) -> dict[tuple, tuple]:
    """Satırın sağ ucundaki numarayı glif konumlarından okur: satır anahtarı → ("N. metin", stil).

    Metin katmanında çok haneli numaralar ters ("٠١" = 10, "31" = 13) veya satırın iki
    ucuna bölünmüş ("١. … ٢" = 12) gelebilir. Rakamlar ekranda her zaman soldan sağa
    dizildiği için glifler x'e göre sıralanınca doğru sayı çıkar.
    """
    out: dict[tuple, str] = {}
    for block in doc[pno].get_text("rawdict")["blocks"]:
        for ln in block.get("lines", []):
            chars = [dict(c, span=sp) for sp in ln["spans"] for c in sp["chars"]]
            # harekeler (ör. "١ُ٧") rakamların arasına düşebilir: görsel sırada yok sayılır
            vis = sorted((c for c in chars if c["c"].strip() and unicodedata.category(c["c"]) != "Mn"),
                         key=lambda c: -c["bbox"][2])
            digits = []
            for c in vis:
                if not c["c"].isdigit():
                    break
                digits.append(c)
            if not 1 <= len(digits) <= 3 or len(vis) == len(digits) or vis[len(digits)]["c"] not in NUMBER_PUNCT:
                continue
            used = {id(c) for c in digits} | {id(vis[len(digits)])}
            num = "".join(c["c"] for c in sorted(digits, key=lambda c: c["bbox"][0]))
            rest = re.sub(r"\s+", " ", "".join(c["c"] for c in chars if id(c) not in used)).strip()
            sp = digits[0]["span"]  # stil numaranın kendi span'ından (satır başı hareke span'ı değil)
            out[_key(ln["bbox"])] = (f"{int(num)}. {rest}", sp["font"], sp["size"], sp.get("color"))
    return out


def _mirror_line(l, w: float, numbers: dict[tuple, tuple]):
    n = numbers.get(_key(l.rect))
    if n:
        text, font, size, color = n
        return replace(l, rect=_mirror(l.rect, w), text=text, font=font, size=size, color=color)
    return replace(l, rect=_mirror(l.rect, w), text=normalize_number(l.text))


def mirror_page(pd: PageData, numbers: dict[tuple, tuple] | None = None) -> PageData:
    w = pd.rect.width
    lines = [_mirror_line(l, w, numbers or {}) for l in pd.lines]
    return replace(pd, lines=lines, graphics=[_mirror(r, w) for r in pd.graphics],
                   hidden=[_mirror(r, w) for r in pd.hidden])


def unmirror_result(res: DocumentResult, widths: dict[int, float]) -> None:
    """Bulunan kırpım kutularını sayfa koordinatına geri çevirir (yerinde)."""
    seen: set[int] = set()
    for q in res.questions:
        for f in q.parts + ([q.instruction] if q.instruction else []):
            if id(f) in seen:  # ortak yönerge birden çok soruya bağlıdır
                continue
            seen.add(id(f))
            f.rect = _mirror(f.rect, widths[f.page])

