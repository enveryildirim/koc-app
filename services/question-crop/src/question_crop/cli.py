"""Komut satırı: question-crop <pdf> [--out output] [--dpi 300]

    question-crop --json <pdf>   # görsel üretmez; soru kutularını JSON olarak stdout'a yazar
"""

from __future__ import annotations

import argparse
import json
import sys
from collections import Counter
from pathlib import Path

from .export import boxes, export, slug
from .pipeline import run
from .validate import needs_review


def main(argv: list[str] | None = None) -> int:
    ap = argparse.ArgumentParser(description="PDF sınav belgelerinden soru kırpma")
    ap.add_argument("pdf", nargs="+", type=Path)
    ap.add_argument("--out", type=Path, default=Path("output"))
    ap.add_argument("--dpi", type=int, default=300)
    ap.add_argument("--json", action="store_true",
                    help="görsel üretme; tek PDF'in soru kutularını JSON olarak yaz (çıkış kodu 0)")
    args = ap.parse_args(argv)

    if args.json:
        if len(args.pdf) != 1:
            ap.error("--json tek PDF alır")
        r = run(args.pdf[0])
        data = boxes(r.doc, r.result.questions, r.flags, r.answers, r.issues)
        sys.stdout.write(json.dumps(data, ensure_ascii=False))
        return 0

    any_review = False
    for pdf in args.pdf:
        r = run(pdf)
        m = export(r.doc, pdf, args.out / slug(pdf.stem), r.result.questions, r.flags, r.answers,
                   r.issues, r.result.page_kinds, args.dpi)
        qs = m["questions"]
        review = [q for q in qs if needs_review(q["flags"])]
        any_review |= bool(review) or bool(m["issues"])
        flag_count = Counter(f for q in qs for f in q["flags"])
        print(f"{pdf.name}: {len(qs)} soru, {len(review)} incelemede, işaretler={dict(flag_count)}")
        for issue in m["issues"]:
            print(f"  ! {issue}")
    return 1 if any_review else 0


if __name__ == "__main__":
    sys.exit(main())
