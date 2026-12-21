"""PDF içindeki cevap anahtarı sayfalarını okur ve içerikteki derslerle eşleştirir."""

from __future__ import annotations

import difflib
import re
from dataclasses import dataclass, field

import pymupdf

from .engine import HEADER_RE, Section
from .pages import page_lines

ANSWER_RE = re.compile(r"^(\d{1,2})\.\s*([A-E])$")
KEY_COLUMN_RANGE = (-60.0, 120.0)  # cevap satırının, başlığın x0'ına göre kabul aralığı (pt)


@dataclass
class KeySection:
    code: str
    name: str
    answers: dict[int, str] = field(default_factory=dict)


def read_answer_key(doc: pymupdf.Document, key_pages: list[int]) -> list[KeySection]:
    sections: list[KeySection] = []
    for p in key_pages:
        heads: list[tuple[pymupdf.Rect, KeySection]] = []
        answers = []
        for line in page_lines(doc, p):
            if m := HEADER_RE.match(line.text):
                ks = KeySection(m.group(1), re.sub(r"\s+", " ", m.group(2)).strip())
                heads.append((line.rect, ks))
                sections.append(ks)
            elif m := ANSWER_RE.match(re.sub(r"\s+", " ", line.text)):
                answers.append((line.rect, int(m.group(1)), m.group(2)))
        for rect, num, letter in answers:
            above = [
                (hr, ks) for hr, ks in heads
                if hr.y1 <= rect.y0 and KEY_COLUMN_RANGE[0] < rect.x0 - hr.x0 < KEY_COLUMN_RANGE[1]
            ]
            if above:
                _, ks = max(above, key=lambda h: (h[0].y1, -abs(rect.x0 - h[0].x0)))
                ks.answers[num] = letter
    return sections


def _norm(name: str) -> str:
    return re.sub(r"[^\wÇĞİÖŞÜçğıöşü]+", " ", name).upper().strip()


def match_sections(content: list[Section], key: list[KeySection]) -> dict[int, KeySection | None]:
    """İçerik bölümü (indeksi) → anahtar bölümü. Önce kod, aynı kodda birden çok ders varsa ad benzerliği.
    Yalnızca başlıklı ("(NNN) DERS") bölümler eşleştirilir; örtük bölümler sonuçta yer almaz."""
    result: dict[int, KeySection | None] = {}
    used: set[int] = set()
    for i, sec in enumerate(content):
        if not sec.explicit:
            continue
        cands = [(j, ks) for j, ks in enumerate(key) if ks.code == sec.code and j not in used]
        if not cands:
            result[i] = None
            continue
        j, ks = max(
            cands,
            key=lambda c: difflib.SequenceMatcher(None, _norm(sec.name), _norm(c[1].name)).ratio(),
        )
        used.add(j)
        result[i] = ks
    return result
