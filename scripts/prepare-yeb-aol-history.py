"""Prepare the two YEB AOL archive exams from the original aol-transfer project."""
import argparse
import csv
import importlib.util
import json
import re
import sys
from collections import defaultdict
from pathlib import Path
from shutil import copyfile
from zipfile import ZipFile

import numpy as np
import pymupdf


def load_master(file):
    text = file.read_text(encoding="utf-8")
    return json.loads(re.search(r"window\.OPTIK_MASTER\s*=\s*([\s\S]+?);\s*$", text)[1])


def load_first_results(root):
    groups = {}
    for filename in ("aol_optik_sonuclar_2026-12-07.csv", "2026-12-14/sonuclar.csv"):
        with (root / filename).open(encoding="utf-8-sig", newline="") as file:
            latest = defaultdict(list)
            for row in csv.DictReader(file, delimiter=";"):
                latest[int(row["Form No"])].append(row)
            groups.update(latest)
    if len(groups) != 36 or sum(map(len, groups.values())) != 362:
        raise ValueError("1. sınavın beklenen 36 form / 362 derslik birleşimi bulunamadı.")
    return {
        form: {r["Ders Kodu"]: (re.findall(r"CIFT|[A-D-]", r["İşaretler"]), int(r["Puan"])) for r in rows}
        for form, rows in groups.items()
    }


def load_second_results(root, first, second):
    if first["geom"] != second["geom"]:
        raise ValueError("İki okuyucunun optik yerleşimi farklı.")
    old = {s["id"]: s for s in first["students"]}
    target = {s["id"]: s for s in second["students"]}
    records = json.loads((root / "genel_2026-12-14/sonuclar.json").read_text())
    result = {}
    for record in records.values():
        form = record["id"]
        courses = record["courses"]
        codes = target[form]["courses"]
        if record["tc"] != old[form]["tc"] or record["tc"] != target[form]["tc"]:
            raise ValueError(f"Form {form} öğrenciyle eşleşmedi.")
        if [c["code"] for c in courses] != old[form]["courses"] or len(courses) < len(codes):
            raise ValueError(f"Form {form} optik kutu sırası doğrulanamadı.")
        if any(mark != "-" for course in courses[len(codes):] for mark in course["answers"]):
            raise ValueError(f"Form {form} için kapsam dışı kutuda işaret var.")
        result[form] = {code: (course["answers"], None) for code, course in zip(codes, courses)}
    if len(result) != 30 or sum(map(len, result.values())) != 279:
        raise ValueError("2. sınavın beklenen 30 form / 279 derslik verisi bulunamadı.")
    return result


def write_results(target, master, raw):
    students = {s["id"]: s for s in master["students"]}
    fields = ["Form No", "T.C.", "Ad Soyad", "Ders Kodu", "Ders Adı", "Doğru", "Yanlış", "Boş", "Puan", "İşaretler"]
    with target.open("w", encoding="utf-8-sig", newline="") as file:
        writer = csv.writer(file, delimiter=";", lineterminator="\n")
        writer.writerow(fields)
        for form, rows in sorted(raw.items()):
            student = students[form]
            if set(rows) != set(student["courses"]):
                raise ValueError(f"Form {form} ders kapsamı eşleşmiyor.")
            for code in student["courses"]:
                course = master["courses"][code]
                marks, original_score = rows[code]
                if len(marks) != len(course["answers"]) or set(marks) - {"A", "B", "C", "D", "-", "CIFT"}:
                    raise ValueError(f"Form {form} / {code} için işaretler geçersiz.")
                correct = sum(mark == answer for mark, answer in zip(marks, course["answers"]))
                blank = marks.count("-")
                points = 10 * correct
                if original_score is not None and points != original_score:
                    raise ValueError(f"Form {form} / {code} kayıtlı puanla eşleşmedi.")
                writer.writerow([form, student["tc"], student["name"], code, course["name"], correct,
                                 len(marks) - correct - blank, blank, points, "".join(marks)])


COLUMNS = [(36, 210), (214, 388), (392, 559)]
PAGE_BOTTOM = 815
NUMBER = re.compile(r"^(\d{1,2})\.(?:\s|$)")
SUBJECT = re.compile(r"^\((\d{3})\)\s+.*")
OPTION = re.compile(r"(?<!\w)([A-D])\s*\)")


def first_groups(doc, scope):
    events = []
    for page in doc:
        top = 117 if page.number == 0 else 32
        blocks = page.get_text("dict", flags=pymupdf.TEXTFLAGS_DICT & ~pymupdf.TEXT_PRESERVE_IMAGES)["blocks"]
        for block in blocks:
            for line in block["lines"]:
                text = "".join(span["text"] for span in line["spans"]).strip()
                x, y = line["bbox"][:2]
                if not top <= y < PAGE_BOTTOM:
                    continue
                col = 0 if x < 211 else 1 if x < 389 else 2
                if match := SUBJECT.fullmatch(text):
                    events.append((page.number, col, y, "subject", match[1]))
                elif -1 < x - COLUMNS[col][0] < 15 and (match := NUMBER.match(text)):
                    events.append((page.number, col, y, "question", int(match[1])))
    events.sort()
    starts = [i for i, event in enumerate(events) if event[3] == "subject"]
    if [events[i][4] for i in starts] != scope:
        raise ValueError("Kitapçıktaki başlık sırası özetle eşleşmedi.")
    for i, start in enumerate(starts):
        end = starts[i + 1] if i + 1 < len(starts) else len(events)
        questions = events[start + 1:end]
        if [e[4] for e in questions] != list(range(1, 11)):
            raise ValueError(f"{events[start][4]} dersinin soru numaraları 1–10 arası değil.")
    return events


def row_whitespace(page, col):
    x1, x2 = COLUMNS[col]
    pix = page.get_pixmap(clip=pymupdf.Rect(x1 + 2, 0, x2 - 4, PAGE_BOTTOM),
                          matrix=pymupdf.Matrix(2, 2), colorspace=pymupdf.csGRAY)
    gray = np.frombuffer(pix.samples, dtype=np.uint8).reshape(pix.height, pix.width)
    return np.count_nonzero(gray < 175, axis=1) <= 1


def split_row(whitespace, y, min_y):
    lo = max(round(min_y * 2), round((y - 34) * 2))
    hi = min(round((y - 1) * 2), len(whitespace))
    blank = np.flatnonzero(whitespace[lo:hi]) + lo if hi > lo else np.array([])
    if not len(blank):
        return max(y - 5, min_y), 0
    runs = np.split(blank, np.where(np.diff(blank) > 1)[0] + 1)
    best = max(runs, key=lambda run: (len(run), run[-1]))
    return float(best.mean() / 2), len(best)


def render_first_group(doc, events, start, bank):
    header = events[start]
    code = header[4]
    whitespace = {}
    for i in range(start + 1, start + 11):
        page_no, col, y, _, number = events[i]
        page = doc[page_no]
        space = whitespace.get((page_no, col))
        if space is None:
            space = whitespace[(page_no, col)] = row_whitespace(page, col)
        top = 117 if page_no == 0 else 32
        if header[:2] == (page_no, col):
            top = max(top, header[2] + 8)
        if i > start + 1 and events[i - 1][:2] == (page_no, col):
            top = max(top, events[i - 1][2] + 12)
        y1, gap = split_row(space, y, top)
        y2, next_gap = PAGE_BOTTOM, 20
        if i + 1 < len(events) and events[i + 1][:2] == (page_no, col):
            following = events[i + 1]
            if following[3] == "subject":
                y2, next_gap = split_row(space, following[2] - 6, y + 12)
            else:
                y2, next_gap = split_row(space, following[2], y + 12)
        if y1 >= y2:
            raise ValueError(f"{code} / {number} için geçersiz kırpım.")
        x1, x2 = COLUMNS[col]
        rect = pymupdf.Rect(x1, y1, x2 - 1, y2)
        text = page.get_text(clip=rect)
        choices = len(set(OPTION.findall(text)))
        quality = (choices, min(gap, next_gap, 14))
        previous = bank[code].get(number)
        if previous is None or quality > previous[0]:
            pix = page.get_pixmap(clip=rect, dpi=210, alpha=False)
            payload = pix.tobytes("png")
            bank[code][number] = (quality, page_no + 1, payload)


def first_images(root, output, master):
    booklets = root / "sinav_kitapciklari_tam"
    summary = json.loads((booklets / "_ozet.json").read_text())
    bank = defaultdict(dict)
    skipped = 0
    with ZipFile(booklets / "talebeler.zip") as archive:
        files = {Path(n).name: n for n in archive.namelist()}
        for form in summary:
            scope = [SUBJECT.fullmatch(label)[1] for label in form["dersler"]]
            with pymupdf.open(stream=archive.read(files[Path(form["dosya"]).name]), filetype="pdf") as doc:
                try:
                    events = first_groups(doc, scope)
                except ValueError:
                    skipped += 1
                    continue
                for index, event in enumerate(events):
                    if event[3] == "subject":
                        render_first_group(doc, events, index, bank)
    if set(bank) != set(master["courses"]):
        raise ValueError("1. sınavda soru kaynağı eksik ders var.")
    rows = []
    for code, items in sorted(bank.items()):
        for number, (quality, page, payload) in sorted(items.items()):
            file = f"ilk-{code}-{number:02}.png"
            (output / file).write_bytes(payload)
            rows.append({"code": code, "number": number, "file": file,
                         "source": f"Kişisel kitapçık, s. {page}", "cropCheck": list(quality)})
    return rows, skipped


def second_images(root, output, master):
    spec = importlib.util.spec_from_file_location("old_booklet_builder", root / "prepare_deneme3.py")
    if spec is None or spec.loader is None:
        raise ValueError("Eski kitapçık hazırlayıcı bulunamadı.")
    mod = importlib.util.module_from_spec(spec)
    sys.modules[spec.name] = mod
    spec.loader.exec_module(mod)
    bank = mod.extract_question_bank()
    rows = []
    for code in sorted(master["courses"]):
        for q in bank[code].questions:
            file = f"ikinci-{code}-{q.qnum:02}.png"
            (output / file).write_bytes(q.img_bytes)
            rows.append({"code": code, "number": q.qnum, "file": file, "source": "Deneme 3 kaynak kitapçıkları"})
    return rows


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("source", type=Path)
    parser.add_argument("output", type=Path)
    args = parser.parse_args()
    source = args.source.resolve()
    output = args.output.resolve()
    output.mkdir(mode=0o700, parents=True)
    images = output / "questions"
    images.mkdir()
    first = load_master(source / "optik_okuyucu/data.js")
    second = load_master(source / "optik_okuyucu/data_deneme3.js")
    (output / "ilk.json").write_text(json.dumps(first, ensure_ascii=False), encoding="utf-8")
    (output / "ikinci.json").write_text(json.dumps(second, ensure_ascii=False), encoding="utf-8")
    copyfile(source / "output/ders_dagilimi_20261125.xlsx", output / "ders_dagilimi.xlsx")
    write_results(output / "ilk.csv", first, load_first_results(source / "output"))
    write_results(output / "ikinci.csv", second, load_second_results(source / "output", first, second))
    first_rows, skipped = first_images(source / "output", images, first)
    second_rows = second_images(source, images, second)
    for slug, rows, expected in (("ilk", first_rows, 680), ("ikinci", second_rows, 500)):
        if len(rows) != expected:
            raise ValueError(f"{slug} soru sayısı {expected} değil.")
        (images / f"{slug}.json").write_text(json.dumps(rows, ensure_ascii=False, indent=2), encoding="utf-8")
    print(json.dumps({"questions": [len(first_rows), len(second_rows)],
                      "unusedFirstBookletCopies": skipped,
                      "firstCropsWithFourOptionsInText": sum(r["cropCheck"][0] == 4 for r in first_rows)}))


if __name__ == "__main__":
    main()
