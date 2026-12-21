"""PDF → sayfa verisi → motor → cevap anahtarı → doğrulama."""

from __future__ import annotations

from dataclasses import dataclass
from pathlib import Path

import pymupdf

from .answer_key import match_sections, read_answer_key
from .engine import DocumentResult, extract
from .pages import classify_page, digital_page
from .rtl import is_rtl, mirror_page, unmirror_result, visual_numbers
from .engine import QNUM_RE, Line
from .rtl_scan import colored_numbers, column_cuts, is_arabic_scan
from .scanned import OCR_LANG, is_blank, recover_numbers, scanned_page, tesseract_available

ARABIC_OCR_LANG = "ara"
from .validate import validate


@dataclass
class PipelineResult:
    doc: pymupdf.Document
    result: DocumentResult
    flags: dict[int, list[str]]
    issues: list[str]
    answers: dict[int, str | None]


def _arabic_scan_numbers(doc, pages, nums, rtl) -> None:
    """Taranmış Osmanlıca sayfalara doğrulanmış numaralardan çapa satırı ekler.

    OCR satırlarındaki numaraya benzeyen bozuk okumalar çapa sayılmasın diye etkisizleştirilir."""
    by_page = {pd.pno: pd for pd in pages if pd.scanned}
    for pd in by_page.values():
        pd.lines[:] = [Line(l.page, l.rect, "~" + l.text, l.font, l.size) if QNUM_RE.match(l.text) else l
                       for l in pd.lines]
    for pno, rect, n in nums:
        w = doc[pno].rect.width
        r = pymupdf.Rect(w - rect.x1, rect.y0, w - rect.x0, rect.y1) if rtl else rect
        by_page[pno].lines.append(Line(pno, r, f"{n}.", "colored-number", 10.0))


def run(pdf: Path) -> PipelineResult:
    doc = pymupdf.open(pdf)
    kinds = {p: classify_page(doc, p) for p in range(doc.page_count)}
    ocr = tesseract_available()
    pages = []
    pre_issues: list[str] = []
    for p, k in kinds.items():
        if k == "scanned" and is_blank(doc[p]):
            kinds[p] = "blank"
    scan_pnos = [p for p, k in kinds.items() if k == "scanned"]
    arabic = bool(ocr and scan_pnos and is_arabic_scan(doc, scan_pnos))
    nums, cuts = [], {}
    if arabic:  # numaralar OCR'dan önce: sütun sınırları OCR satırlarını bölmek için gerekir
        nums, why = colored_numbers(doc, scan_pnos)
        if why:
            pre_issues.append(f"Taranmış Osmanlıca belge: soru numaraları doğrulanamadı ({why}); numara verilmedi.")
        else:
            cuts = column_cuts(doc, nums)
    for p, k in kinds.items():
        if k == "digital":
            pages.append(digital_page(doc, p))
        elif k == "scanned" and ocr:
            pages.append(scanned_page(doc, p, ARABIC_OCR_LANG if arabic else OCR_LANG, cuts.get(p, ())))
    if ocr and not arabic:
        recover_numbers(doc, pages)
    rtl = is_rtl(pages)
    if rtl:  # sağdan sola: aynala → motor → geri aynala
        pages = [mirror_page(pd, None if pd.scanned else visual_numbers(doc, pd.pno)) for pd in pages]
    if arabic:
        _arabic_scan_numbers(doc, pages, nums, rtl)
    res = extract(pages, kinds)
    if rtl:
        unmirror_result(res, {p: doc[p].rect.width for p in range(doc.page_count)})

    key_pages = [p for p, k in res.page_kinds.items() if k == "answer_key"]
    key_match = None
    answers: dict[int, str | None] = {qi: q.inline_answer for qi, q in enumerate(res.questions)}
    if key_pages and any(s.explicit for s in res.sections):
        key = read_answer_key(doc, key_pages)
        key_match = match_sections(res.sections, key)
        sec_index = {id(s): i for i, s in enumerate(res.sections)}
        for qi, q in enumerate(res.questions):
            si = sec_index[id(q.section)]
            if si in key_match and key_match[si] is not None:
                answers[qi] = key_match[si].answers.get(q.number)

    flags, issues = validate(res.sections, res.questions, key_match)
    scanned = [p + 1 for p, k in res.page_kinds.items() if k == "scanned"]
    if scanned and not ocr:
        issues.append(f"Tesseract kurulu değil; taranmış sayfalar atlandı: {scanned}")
    issues += pre_issues + res.warnings
    return PipelineResult(doc, res, flags, issues, answers)
