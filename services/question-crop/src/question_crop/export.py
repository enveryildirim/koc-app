"""Soruları PNG olarak render eder ve manifest.json yazar."""

from __future__ import annotations

import json
import re
import unicodedata
from pathlib import Path

import numpy as np
import pymupdf

from .engine import Fragment, Question
from .validate import needs_review

PART_GAP = 8.0  # birleştirilen parçalar arasındaki boşluk (pt)
TR_ASCII = str.maketrans("çğıöşüÇĞİÖŞÜ", "cgiosuCGIOSU")


def slug(text: str) -> str:
    text = unicodedata.normalize("NFKD", text.translate(TR_ASCII)).encode("ascii", "ignore").decode()
    return re.sub(r"[^A-Za-z0-9]+", "-", text).strip("-").lower()


def render(doc: pymupdf.Document, fragments: list[Fragment], dpi: int) -> pymupdf.Pixmap:
    """Her parça kendi sayfasından kırpılır (sayfa döndürmesi get_pixmap'te çözülür);
    çok parça beyaz boşlukla alt alta dizilir."""
    pixes = [doc[f.page].get_pixmap(clip=f.rect, dpi=dpi, alpha=False, colorspace=pymupdf.csRGB)
             for f in fragments]
    if len(pixes) == 1:
        return pixes[0]
    gap = round(PART_GAP * dpi / 72)
    width = max(p.width for p in pixes)
    rows = []
    for k, p in enumerate(pixes):
        a = np.frombuffer(p.samples, dtype=np.uint8).reshape(p.height, p.stride)[:, : p.width * 3]
        a = a.reshape(p.height, p.width, 3)
        rows.append(np.pad(a, ((0, 0), (0, width - p.width), (0, 0)), constant_values=255))
        if k < len(pixes) - 1:
            rows.append(np.full((gap, width, 3), 255, dtype=np.uint8))
    img = np.ascontiguousarray(np.vstack(rows))
    return pymupdf.Pixmap(pymupdf.csRGB, width, img.shape[0], img.tobytes(), False)


def boxes(
    doc: pymupdf.Document,
    questions: list[Question],
    flags: dict[int, list[str]],
    answers: dict[int, str | None],
    issues: list[str],
) -> dict:
    """Görsel üretmeden soru kutuları (başka uygulamanın kesme ekranı için).

    Kutular sayfanın görüntülenen hâline göre 0–1 oranlıdır (sayfa döndürmesi dahil; pdf.js
    görünümüyle aynı). Sayfa 1 tabanlıdır.
    """
    def norm(f: Fragment) -> dict:
        pr = doc[f.page].rect
        x0, y0 = max(f.rect.x0, pr.x0), max(f.rect.y0, pr.y0)
        x1, y1 = min(f.rect.x1, pr.x1), min(f.rect.y1, pr.y1)
        return {"page": f.page + 1, "x": round((x0 - pr.x0) / pr.width, 5), "y": round((y0 - pr.y0) / pr.height, 5),
                "w": round((x1 - x0) / pr.width, 5), "h": round((y1 - y0) / pr.height, 5)}

    out = []
    for qi, q in enumerate(questions):
        q_flags = flags.get(qi, [])
        out.append({
            "section": f"{q.section.code} {q.section.name}".strip(),
            "number": q.number,
            "answer": answers.get(qi),
            "parts": [norm(f) for f in q.parts],
            "instruction": norm(q.instruction) if q.instruction else None,
            "flags": q_flags,
            "review": needs_review(q_flags),
        })
    return {"version": 1, "pages": len(doc), "issues": issues, "questions": out}


def question_dir(out: Path, q: Question) -> Path:
    return out / f"{q.section.code}-{slug(q.section.name)}"


def export(
    doc: pymupdf.Document,
    pdf_path: Path,
    out: Path,
    questions: list[Question],
    flags: dict[int, list[str]],
    answers: dict[int, str | None],
    issues: list[str],
    page_kinds: dict[int, str],
    dpi: int,
) -> dict:
    out.mkdir(parents=True, exist_ok=True)
    records = []
    used: set[Path] = set()
    for qi, q in enumerate(questions):
        frags = ([q.instruction] if q.instruction else []) + q.parts
        rel = None
        if q.parts:
            # Aynı numara bölümde ikinci kez geçebilir (alternatif blok, baskı hatası):
            # üstüne yazılmasın, 31-2.png olarak kaydedilsin.
            target = question_dir(out, q) / f"{q.number:02d}.png"
            k = 1
            while target in used:
                k += 1
                target = question_dir(out, q) / f"{q.number:02d}-{k}.png"
            used.add(target)
            target.parent.mkdir(parents=True, exist_ok=True)
            render(doc, frags, dpi).save(target)
            rel = target.relative_to(out).as_posix()
        q_flags = flags.get(qi, [])
        records.append({
            "section_code": q.section.code,
            "section_name": q.section.name,
            "number": q.number,
            "answer": answers.get(qi),
            "image": rel,
            "parts": [
                {"page": f.page + 1, "bbox_pt": [round(v, 2) for v in f.rect]} for f in q.parts
            ],
            "instruction": q.instruction.text if q.instruction else None,
            "text": q.text,
            "flags": q_flags,
        })
    manifest = {
        "pdf": pdf_path.name,
        "dpi": dpi,
        "page_kinds": {str(p + 1): k for p, k in page_kinds.items()},
        "issues": issues,
        "questions": records,
    }
    (out / "manifest.json").write_text(json.dumps(manifest, ensure_ascii=False, indent=2), encoding="utf-8")
    return manifest
