"""Doğrulama katmanı: şüpheli her soru işaretlenir, hiçbir hata sessizce geçmez."""

from __future__ import annotations

from collections import defaultdict

from .answer_key import KeySection
from .engine import Question, Section, is_complete

MIN_SECTION_QUESTIONS = 3  # bundan az soru içeren örtük bölüm şüphelidir
MC_DOC_RATIO = 0.6       # dolu soruların bu oranında A-D varsa belge çoktan seçmelidir
OVERLAP_MIN_AREA = 100.0  # pt²; bundan büyük kesişim çakışma sayılır (kırpım boşlukları hariç)
# Dizi kusuru yerelleştirme: tek bir kaçan, fazla ya da yanlış basılmış numara en çok 3 soruyu
# komşusuyla uyuşmaz yapar ([29, 31]; [14, 7, 15]; [2, 4, 4]). Bundan fazlası ya da 1'den
# başlamayan bölüm yapısal bozukluktur: bölümün tamamı incelemeye gider.
MAX_SEQ_SITES = 2
MAX_SITE_LEN = 3

# Bilgi amaçlı işaretler incelemeye göndermez.
INFO_FLAGS = {"multi_part", "alternative"}


def is_multiple_choice(questions: list[Question]) -> bool:
    filled = [q for q in questions if not q.empty]
    if not filled:
        return False
    with_options = sum(1 for q in filled if is_complete(q))
    return with_options / len(filled) >= MC_DOC_RATIO


def validate(
    sections: list[Section],
    questions: list[Question],
    key_match: dict[int, KeySection | None] | None,
) -> tuple[dict[int, list[str]], list[str]]:
    """(soru indeksi → işaretler, belge düzeyi sorunlar) döndürür."""
    flags: dict[int, list[str]] = defaultdict(list)
    issues: list[str] = []
    sec_index = {id(s): i for i, s in enumerate(sections)}
    by_section: dict[int, list[int]] = defaultdict(list)
    for qi, q in enumerate(questions):
        by_section[sec_index[id(q.section)]].append(qi)

    for si, sec in enumerate(sections):
        qis = by_section.get(si, [])
        numbers = [questions[qi].number for qi in qis]
        if numbers != list(range(1, len(numbers) + 1)):
            alt, bad = sequence_check(numbers)
            for k in alt:
                flags[qis[k]].append("alternative")
            if alt:
                issues.append(f"{sec.key}: aynı numaralı alternatif bloklar (ör. mezhebe göre) "
                              f"{sorted({numbers[k] for k in alt})}")
            if bad is None:
                issues.append(f"{sec.key}: numara sırası bozuk {numbers}")
                bad = set(range(len(qis)))
            elif bad:
                issues.append(f"{sec.key}: numara sırası yer yer bozuk "
                              f"{sorted({numbers[k] for k in bad})} {numbers}")
            for k in bad:
                flags[qis[k]].append("sequence")
        if not sec.explicit and len(qis) < MIN_SECTION_QUESTIONS:
            issues.append(f"{sec.key}: yalnızca {len(qis)} soru (şüpheli bölüm)")
            for qi in qis:
                flags[qi].append("short_section")
        if key_match is not None and sec.explicit:
            ks = key_match.get(si)
            if ks is None:
                issues.append(f"{sec.key}: cevap anahtarında karşılığı yok")
                for qi in qis:
                    flags[qi].append("no_key")
            elif sorted(ks.answers) != sorted(numbers):
                issues.append(f"{sec.key}: anahtar {len(ks.answers)} soru, bulunan {len(numbers)}")
                for qi in qis:
                    flags[qi].append("key_count")

    mc = is_multiple_choice(questions)
    for qi, q in enumerate(questions):
        if not q.parts or q.empty:
            flags[qi].append("empty")
            continue
        if mc and not is_complete(q):
            flags[qi].append("options")
        # Son şıktan sonra kopuk içerik: başka sorunun parçası olabilir. OCR'da güvenilmez.
        if mc and any(f.trailing for f in q.parts) and not any(f.ocr for f in q.parts):
            flags[qi].append("trailing")
        if q.shared_doubt:
            flags[qi].append("instruction")
        if len(q.parts) > 1:
            # Çoktan seçmelide devam parçası yalnızca şıklar eksikken alınır; açık uçluda
            # bu güvence yok, bu yüzden bölünmüş soru incelemeye gider.
            # OCR metninde şık okuması güvenilmez: birleştirme kararı da güvenilmez.
            ocr = any(f.ocr for f in q.parts)
            flags[qi].append("multi_part" if mc and not ocr else "multi_part_open")

    frags = [(qi, f) for qi, q in enumerate(questions) for f in q.parts]
    for a in range(len(frags)):
        for b in range(a + 1, len(frags)):
            (qa, fa), (qb, fb) = frags[a], frags[b]
            if qa != qb and fa.page == fb.page:
                inter = fa.rect & fb.rect
                if not inter.is_empty and inter.width * inter.height > OVERLAP_MIN_AREA:
                    flags[qa].append("overlap")
                    flags[qb].append("overlap")
    return {k: sorted(set(v)) for k, v in flags.items()}, issues


def sequence_check(numbers: list[int]) -> tuple[set[int], set[int] | None]:
    """(alternatif bloklardaki konumlar, incelenecek konumlar) döndürür.

    Alternatif blok: bir aralık (a..b) biter bitmez aynen yeniden basılmış ve dizi b+1 ile
    sürüyor (ör. Hanefî/Şâfiî için 31–35 iki kez). İki blok da alternatiftir; ikinci blok dizi
    denetiminden çıkarılır. 1'den başlayan blok kabul edilmez (soru içindeki "1. 2. 3."
    maddeleri olabilir).
    İncelenecek konumlar: bir önceki ya da sonraki numarayla ardışık olmayan sorular.
    Kusur yerelleştirilemiyorsa (bkz. MAX_SEQ_SITES) None.
    """
    alt: set[int] = set()
    second: set[int] = set()
    i = 1
    while i < len(numbers):
        a, b = numbers[i], numbers[i - 1]
        n = b - a + 1
        block = list(range(a, b + 1))
        if (1 < a < b and i >= n and numbers[i:i + n] == block and numbers[i - n:i] == block
                and (i + n == len(numbers) or numbers[i + n] == b + 1)):
            alt.update(range(i - n, i + n))
            second.update(range(i, i + n))
            i += n
        else:
            i += 1
    keep = [k for k in range(len(numbers)) if k not in second]
    seq = [numbers[k] for k in keep]
    # Başı sağlam olmalı: [1, 18, 19, …] taranmışta sahte bir "1" ile başlayan örtük bölümdür.
    if not seq or seq[:2] != [1, 2][:len(seq)]:
        return alt, None
    # Tekrar eden numara (alternatif blok dışında) her yerde kusurludur: [1, 2, 3, 1, 2, 3, 4]
    # gibi geri sıçramada sahte 2, 3 komşularıyla ardışık görünür.
    count = defaultdict(int)
    for n in seq:
        count[n] += 1
    bad_j = [j for j in range(len(seq))
             if count[seq[j]] > 1
             or (j and seq[j - 1] + 1 != seq[j]) or (j + 1 < len(seq) and seq[j + 1] - 1 != seq[j])]
    sites: list[list[int]] = []
    for j in bad_j:
        if sites and sites[-1][-1] == j - 1:
            sites[-1].append(j)
        else:
            sites.append([j])
    if len(sites) > MAX_SEQ_SITES or any(len(s) > MAX_SITE_LEN for s in sites):
        return alt, None
    return alt, {keep[j] for j in bad_j}


def needs_review(flags: list[str]) -> bool:
    return any(f not in INFO_FLAGS for f in flags)
