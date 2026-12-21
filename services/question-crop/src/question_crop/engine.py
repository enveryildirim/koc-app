"""Soru bölgesi çıkarım motoru. Kaynaktan bağımsızdır: dijital sayfa (metin katmanı) ve
taranmış sayfa (OCR) aynı `PageData` biçimine çevrilip buraya verilir.

Yöntem:
1. Üst/alt bilgi satırları (sayfalarda aynı yerde tekrar eden) ayıklanır.
2. Soru numarasına benzeyen satırlar stile göre gruplanır; ardışık artan numara dizisini en
   iyi oluşturan stil, belgenin soru numarası stili seçilir (kapak kuralları, kazanım kodları,
   "1. SINAV" gibi başlıklar böylece elenir).
3. Sütunlar, seçilen numaraların x kümelerinden çıkar.
4. Her çapanın (ders başlığı / soru numarası) bölgesi, aynı sütundaki bir sonraki çapaya
   kadardır. Bölgenin kutusu, içindeki metin ve grafik öğelerinin birleşimidir.
5. Ders başlığı yoksa numara 1'e döndüğünde yeni (örtük) bölüm başlar.

Koordinatlar PDF noktası (pt) cinsindendir.
"""

from __future__ import annotations

import re
from collections import Counter, defaultdict
from dataclasses import dataclass, field

import pymupdf

QNUM_RE = re.compile(r"^(\d{1,3})[.)](?:\s|$)")
HEADER_RE = re.compile(r"^\((\d{3})\)\s*(.+)$")
# Ortak yönerge: "1 - 9. sorularda", "11 ve 12. sorular", "9, 10, 11 ve 12. soruları".
GROUP_RE = re.compile(
    r"(\d{1,2})(?:\s*,\s*\d{1,2})*\s*(?:[-–—]|ve)\s*(\d{1,2})\s*\.\s*soru", re.IGNORECASE
)
# Osmanlıca ortak yönerge: "٩، ١٠، ١١ و ١٢. سؤاللرى ويريلن متنه كوره …" (OCR kelime sırasını
# ters verebilir: "ويريلن سؤاللرى"). Rakamların sırası metin katmanında bozuk gelir; aralık
# rakam kümesinden çözülür (_resolve_group).
GROUP_AR_RE = re.compile(
    r"سؤاللر[ىیي]\s+(?:وير|يوقار)|(?:ويري?لن|يوقاريد\S*)\s+سؤاللر[ىیي]"
)
ARABIC_DIGITS = str.maketrans("٠١٢٣٤٥٦٧٨٩۰۱۲۳۴۵۶۷۸۹", "01234567890123456789")
GROUP_MAX = 15  # bir yönergenin kapsayabileceği en çok soru
# Şık etiketi: Latin A-E veya Osmanlıca/Arapça ا ب ج د ه (sağdan sola belgeler).
OPTION_RE = re.compile(r"(?<![A-Za-zÇĞİÖŞÜçğıöşü0-9\u0621-\u064A])([A-E]|[\u0627\u0628\u062C\u062F\u0647])\)")
ARABIC_OPTION = {"\u0627": "A", "\u0628": "B", "\u062C": "C", "\u062F": "D", "\u0647": "E"}
# Testler arası yönlendirme ("TÜRKÇE TESTİ BİTTİ. / ... TESTİNE GEÇİNİZ.") soru içeriği değildir.
END_OF_TEST_RE = re.compile(
    r"^(?:.*\bTEST[İI]? B[İI]TT[İI]|.*\bTEST[İI]NE GEÇ[İI]N[İI]Z|CEVAPLARINIZI KONTROL ED[İI]N[İI]Z)\s*[.!]?\s*$")
ANSWER_IN_TEXT_RE = re.compile(r"DOĞRU\s+CEVAP\s*:\s*([A-E])\b")

# Adlandırılmış sabitler (pt)
ANCHOR_X_TOL = 8.0          # numaranın, sütun numara kümesinin sınırlarından sapma toleransı
COLUMN_GAP = 40.0           # sütun numara kümelerini ayıran en küçük x farkı
COLUMN_LEFT_PAD = 6.0       # sütun sınırının en soldaki numaradan ne kadar solda başladığı
MIN_COLUMN_ANCHORS = 2      # bir x kümesinin sütun sayılması için en az numara
MIN_RUN = 3                 # stil seçimi: yalnızca en az bu uzunlukta kesintisiz diziler sayılır
RUNNING_LINE_RATIO = 0.5    # sayfaların bu oranında aynı yerde tekrar eden satır = üst/alt bilgi
RUNNING_Y_TOL = 3.0         # pt; üst/alt bilgi satırlarının sayfalar arası dikey konum toleransı
RUNNING_BAND = 0.15         # üst/alt bilgi yalnızca sayfanın üst/alt bu oranında aranır
RUNNING_GRAPHIC_BAND = 0.05  # sayfanın en üst/alt şeridi (toleranslı tekrar eşleşmesi)
RUNNING_GRAPHIC_TOL = 8.0  # pt; banttaki tekrar eden grafiklerde konum toleransı
SEPARATOR_MAX_W = 10.0      # sütun ayıracı / dik kenar yazısı şeridinin en büyük genişliği
DASH_MAX = 5.0              # kesik çizgi parçasının en büyük boyutu
DASH_MIN_COUNT = 10         # kesik sütun ayıracı sayılmak için en az parça
CROP_PAD = 4.0              # kırpım kutusuna eklenen boşluk
TOUCH_GAP = 1.5             # çapa satırına zincirle bağlı sayılacak en büyük dikey boşluk
WIDE_TOL = 10.0             # satır sütun sınırını bu kadar aşarsa soru tam genişlik sayılır
SMALL_ITEM_LINES = 1.5      # zincire katılabilecek küçük öğenin en büyük yüksekliği (satır cinsinden)
SAME_ROW_MAX_LINES = 3.0    # soru numarasıyla aynı satırdaki öğe en fazla bu kadar satır yüksekliğinde
GRAPHIC_CONTAIN = 0.8       # grafiğin en az bu oranı bölgenin yatay aralığında olmalı
MAX_CLIMB_LINES = 2.0       # zincir, çapa satırının en fazla bu kadar satır yüksekliği üstüne çıkar
TRAIL_GAP_LINES = 1.0       # son şıktan sonra bu kadar satır boşlukla kopuk içerik = "trailing"
STAMP_SHORT_MAX = 20.0      # logo damgası: kısa kenar en fazla (dar rozet)
STAMP_LONG = (30.0, 150.0)  # logo damgası: uzun kenar aralığı
STAMP_MIN_POSITIONS = 3     # logo damgası en az bu kadar farklı konumda görülmeli


# --------------------------------------------------------------------------- veri yapıları

@dataclass(eq=False)
class Line:
    page: int
    rect: pymupdf.Rect
    text: str
    font: str
    size: float
    color: int | None = None  # ilk görünür span'ın sRGB rengi (dijital); OCR'da yok

    @property
    def bold(self) -> bool:
        return any(k in self.font for k in ("Bold", "Black", "Heavy"))

    @property
    def style(self) -> tuple[str, float, int | None]:
        """Font, boyut ve renk: soru numarası çoğu zaman renkli, soru içindeki maddeler siyahtır."""
        return (self.font, round(self.size * 2) / 2, self.color)


@dataclass
class PageData:
    pno: int
    rect: pymupdf.Rect
    lines: list[Line]
    graphics: list[pymupdf.Rect]  # çizim ve görsel kutuları (metin dışı içerik)
    hidden: list[pymupdf.Rect] = field(default_factory=list)  # görünmez (beyaz) çizimler: yalnızca damga tespiti
    scanned: bool = False  # taranmış sayfa: grafikler mürekkep bloğudur, damga kuralları uygulanmaz


@dataclass
class Fragment:
    """Bir sayfadaki tek dikdörtgen kırpım parçası."""

    page: int
    rect: pymupdf.Rect
    text: str = ""
    n_items: int = 0
    first: int | None = None  # yönerge ise kapsadığı ilk soru
    last: int | None = None   # yönerge ise kapsadığı son soru
    ocr: bool = False         # metni OCR'dan gelir (tamamlanma kararı güvenilmez)
    trailing: bool = False    # son şık satırının altında ondan kopuk içerik var (ör. sonraki sorunun yönergesi)
    digits: str | None = None  # Osmanlıca yönerge: satırdaki rakamlar (sırası güvenilmez)
    uncertain_page: int | None = None  # yönerge aralığı çözülemedi: ilk sorusunun sayfası


@dataclass
class Section:
    code: str
    name: str
    page: int
    explicit: bool  # "(NNN) DERS" başlığıyla mı açıldı, yoksa numara 1'e dönünce mi

    @property
    def key(self) -> str:
        return f"{self.code} {self.name}"


@dataclass
class Question:
    section: Section
    number: int
    anchor: Line
    parts: list[Fragment] = field(default_factory=list)
    instruction: Fragment | None = None
    shared_doubt: bool = False  # aralığı çözülemeyen bir ortak yönergenin kapsamında olabilir

    @property
    def text(self) -> str:
        return "\n".join(p.text for p in self.parts)

    @property
    def empty(self) -> bool:
        """Yalnızca numaradan ibaret (ör. örnek kitapçıktaki yer tutucu)."""
        return sum(p.n_items for p in self.parts) <= 1

    @property
    def options(self) -> set[str]:
        return {ARABIC_OPTION.get(o, o) for o in OPTION_RE.findall(self.text)}

    @property
    def inline_answer(self) -> str | None:
        m = ANSWER_IN_TEXT_RE.search(self.text)
        return m.group(1) if m else None


@dataclass
class DocumentResult:
    sections: list[Section]
    questions: list[Question]
    page_kinds: dict[int, str]
    warnings: list[str] = field(default_factory=list)


# --------------------------------------------------------------------------- yardımcılar

def _running_signature(line: Line) -> tuple[float, str]:
    """Dikey merkez + metin. Sayfa numarası gibi değişen rakamlar '#' olur; ancak soru
    numarasına benzeyen satırlarda rakam korunur (her sayfanın aynı yerinde duran farklı
    numaralar üst bilgi sanılmasın). Merkez kullanılır: "7" ile "10"un glif kutuları farklı
    yükseklikte başlar ama ortaları aynıdır. Eşleştirme RUNNING_Y_TOL toleransıyla yapılır."""
    text = line.text if QNUM_RE.match(line.text) else re.sub(r"\d+", "#", line.text)
    return ((line.rect.y0 + line.rect.y1) / 2, text)


def _cluster(values: list[float], gap: float) -> list[list[float]]:
    clusters: list[list[float]] = []
    for v in sorted(values):
        if clusters and v - clusters[-1][-1] < gap:
            clusters[-1].append(v)
        else:
            clusters.append([v])
    return clusters


def _qnum(line: Line) -> int:
    return int(QNUM_RE.match(line.text).group(1))


def is_complete(q: Question) -> bool:
    """Şıkların tümü (A-D) görüldüyse soru tamamdır; devam parçası almaz.

    OCR metninde ara harfler (özellikle C) sık bozulur. Kırpım dikdörtgen olduğundan ilk
    (A) ve son (D) şık içerideyse aradakiler de içeridedir (liste, 2x2, tek satır)."""
    need = set("AD") if any(f.ocr for f in q.parts) else set("ABCD")
    return need <= q.options


def select_number_style(cands: list[Line]) -> list[Line]:
    """Ardışık numara dizisini en iyi oluşturan stilin adaylarını döndürür."""
    groups: dict[tuple[str, float], list[Line]] = defaultdict(list)
    for line in cands:
        groups[line.style].append(line)
    best: list[Line] = []
    best_score = 0
    for lines in groups.values():
        lefts = [min(c) for c in _cluster([l.rect.x0 for l in lines], COLUMN_GAP)]
        col = lambda x: max(i for i, left in enumerate(lefts) if x >= left - 0.01)
        ordered = sorted(lines, key=lambda l: (l.page, col(l.rect.x0), l.rect.y0))
        nums = [_qnum(l) for l in ordered]
        # Puan: en az MIN_RUN uzunluğundaki kesintisiz (n, n+1, n+2, ...) dizilerin toplam uzunluğu.
        # Şekil etiketleri ("1. kat", "2. kat") gibi kopuk çiftler puan getirmez.
        score, run = 0, 1
        for a, b in zip(nums, nums[1:] + [None]):
            if b is not None and b == a + 1:
                run += 1
                continue
            if run >= MIN_RUN:
                score += run
            run = 1
        if score > best_score:
            best, best_score = lines, score
    return best if best_score else []


# --------------------------------------------------------------------------- ana akış

def extract(pages_in: list[PageData], page_kinds: dict[int, str]) -> DocumentResult:
    kinds = dict(page_kinds)
    warnings: list[str] = []
    pages = {pd.pno: pd for pd in pages_in}
    if not pages:
        return DocumentResult([], [], kinds, [])

    # 1) Üst/alt bilgi
    def in_band(pd: PageData, line: Line) -> bool:
        h = pd.rect.height
        return line.rect.y1 < h * RUNNING_BAND or line.rect.y0 > h * (1 - RUNNING_BAND)

    band_sigs = {p: [(l, _running_signature(l)) for l in pd.lines if in_band(pd, l)]
                 for p, pd in pages.items()}
    by_text: dict[str, list[tuple[int, float]]] = defaultdict(list)
    for p, sigs in band_sigs.items():
        for _, (y, t) in sigs:
            by_text[t].append((p, y))
    need_lines = max(2, RUNNING_LINE_RATIO * len(pages))
    running_ids: set[int] = set()
    for p, sigs in band_sigs.items():
        for l, (y, t) in sigs:
            if len({q for q, yy in by_text[t] if abs(yy - y) <= RUNNING_Y_TOL}) >= need_lines:
                running_ids.add(id(l))
    body = {
        p: [l for l in pd.lines if id(l) not in running_ids]
        for p, pd in pages.items()
    }

    def content_band(pd: PageData) -> tuple[float, float]:
        top, bottom = 0.0, pd.rect.height
        for l in pd.lines:
            if id(l) in running_ids:
                if l.rect.y1 < pd.rect.height / 2:
                    top = max(top, l.rect.y1 + 2)
                else:
                    bottom = min(bottom, l.rect.y0 - 2)
        return top, bottom

    bands = {p: content_band(pd) for p, pd in pages.items()}

    # Arka plan grafikleri: sayfaların çoğunda aynı konumda tekrar eden çizimler (filigran,
    # logo, sayfa çerçevesi). Soru içeriği sayılmaz.
    gsig = lambda r: (round(r.x0), round(r.y0), round(r.x1), round(r.y1))
    g_count = Counter(sig for pd in pages.values() for sig in {gsig(r) for r in pd.graphics})
    background = {s for s, c in g_count.items() if c >= max(2, RUNNING_LINE_RATIO * len(pages))}
    # Taramada konum sayfadan sayfaya birkaç piksel kayar: sayfanın en dış şeridindeki
    # grafikler toleransla eşleştirilir (köşe süsleri, sayfa numarası). Şerit dar tutulur;
    # sütun başındaki soru numarası gibi her sayfada benzer yerde duran içerik silinmesin.
    need = max(2, RUNNING_LINE_RATIO * len(pages))
    band_g = {p: [r for r in pd.graphics
                  if r.y1 < pd.rect.height * RUNNING_GRAPHIC_BAND
                  or r.y0 > pd.rect.height * (1 - RUNNING_GRAPHIC_BAND)]
              for p, pd in pages.items()}
    near = lambda a, b: max(abs(a.x0 - b.x0), abs(a.y0 - b.y0), abs(a.x1 - b.x1), abs(a.y1 - b.y1)) <= RUNNING_GRAPHIC_TOL
    for p, rs in band_g.items():
        for r in rs:
            if 1 + sum(any(near(r, o) for o in band_g[q]) for q in band_g if q != p) >= need:
                background.add(gsig(r))

    # Damgalar: dağıtıcının sayfalara bastığı logo ve reklam şeritleri. Arka plandan farkı,
    # her sayfada farklı yükseklikte durmaları.
    # a) Logo: aynı boyutta (döndürülmüş dahil) dar rozet, sayfaların çoğunda, çok konumda.
    def skey(r):
        return tuple(sorted((round(r.width), round(r.height))))
    seen: dict[tuple, set] = defaultdict(set)
    digital = {p: pd for p, pd in pages.items() if not pd.scanned}
    for p, pd in digital.items():
        for r in pd.graphics + pd.hidden:
            a, b = skey(r)
            if a <= STAMP_SHORT_MAX and STAMP_LONG[0] <= b <= STAMP_LONG[1]:
                seen[(a, b)].add((p, round(r.x0), round(r.y0)))
    logo_keys = {k for k, v in seen.items()
                 if len({x[0] for x in v}) >= need and len({x[1:] for x in v}) >= STAMP_MIN_POSITIONS}
    stamp_rects: dict[int, list[pymupdf.Rect]] = defaultdict(list)
    for p, pd in digital.items():
        for r in pd.graphics + pd.hidden:
            if skey(r) in logo_keys:
                stamp_rects[p].append(r + (-1, -1, 1, 1))
    # b) Metin şeridi: aynı metin aynı x'te, en az iki sayfada farklı yükseklikte; aynı satırda
    # en az iki böyle satır (tek bir tekrar eden cümle, ör. "Buna göre ...", damga sayılmaz).
    tkey = lambda l: (l.text.strip(), round(l.rect.x0))
    occ: dict[tuple, set] = defaultdict(set)
    for p in digital:
        for l in body[p]:
            if len(l.text.strip()) >= 4 and not QNUM_RE.match(l.text) and not OPTION_RE.search(l.text):
                occ[tkey(l)].add((p, round(l.rect.y0)))
    rep = {k for k, v in occ.items() if len({x[0] for x in v}) >= 2 and len({x[1] for x in v}) >= 2}
    for p in digital:
        cand = [l for l in body[p] if tkey(l) in rep]
        rows = [l for l in cand if sum(abs(o.rect.y0 - l.rect.y0) < 3 for o in cand) >= 2]
        if not rows:
            continue
        band = pymupdf.Rect(min(l.rect.x0 for l in rows), min(l.rect.y0 for l in rows) - 3,
                            max(l.rect.x1 for l in rows), max(l.rect.y1 for l in rows) + 3)
        others = [l for l in body[p] if l not in rows and l.rect.intersects(band)]
        if others:  # şeritte başka metin var: damga değil, dokunma
            continue
        stamp_rects[p].append(pymupdf.Rect(pages[p].rect.x0, band.y0, pages[p].rect.x1, band.y1))
    # c) Test sonu yönlendirmesi: eşleşen satır + aynı stilde bitişik satırlar tek blok.
    for p in pages:
        block = [l for l in body[p] if END_OF_TEST_RE.match(l.text.strip())]
        grown = True
        while block and grown:
            grown = False
            for l in body[p]:
                if l in block:
                    continue
                if any(l.style == b.style and l.rect.x0 < b.rect.x1 and l.rect.x1 > b.rect.x0
                       and -0.8 * b.size < l.rect.y0 - b.rect.y1 < 0.8 * b.size
                       or l.style == b.style and l.rect.x0 < b.rect.x1 and l.rect.x1 > b.rect.x0
                       and -0.8 * b.size < b.rect.y0 - l.rect.y1 < 0.8 * b.size for b in block):
                    block.append(l)
                    grown = True
        if block:
            r = pymupdf.Rect()
            for l in block:
                r |= l.rect
            h = max(l.rect.height for l in block)
            stamp_rects[p].append(r + (-h, -h, h, h))
    for p in pages:
        if stamp_rects[p]:
            body[p] = [l for l in body[p] if not any(s.contains(l.rect) for s in stamp_rects[p])]

    # a2) Büyük gezici süs (ör. filigran mührünün opak parçaları): aynı boyutta, sayfaların
    # çoğunda, çok konumda ve içinde metin yok. Yalnızca grafiğin kendisi atlanır; içindekiler
    # (varsa) kalır. Damga ve yönlendirme satırları ayıklandıktan sonra bakılır.
    big: dict[tuple, set] = defaultdict(set)
    for p, pd in digital.items():
        for r in pd.graphics:
            a, b = skey(r)
            if a >= STAMP_LONG[0] and not any(r.contains(l.rect) for l in body[p]):
                big[(a, b)].add((p, round(r.x0), round(r.y0)))
    roam_keys = {k for k, v in big.items()
                 if len({x[0] for x in v}) >= need and len({x[1:] for x in v}) >= STAMP_MIN_POSITIONS}
    roaming = {(p, gsig(r)) for p, pd in digital.items() for r in pd.graphics
               if skey(r) in roam_keys and not any(r.contains(l.rect) for l in body[p])}

    # 2) Soru numarası stili
    cands = [l for p in pages for l in body[p] if QNUM_RE.match(l.text)]
    chosen = select_number_style(cands)
    if not chosen:
        for p in pages:
            kinds[p] = "no_questions"
        return DocumentResult([], [], kinds, ["Soru numarası dizisi bulunamadı."])

    # 3) Sütunlar: seçilen numaraların x kümeleri
    clusters = [c for c in _cluster([l.rect.x0 for l in chosen], COLUMN_GAP)
                if len(c) >= MIN_COLUMN_ANCHORS]
    if not clusters:
        clusters = _cluster([l.rect.x0 for l in chosen], COLUMN_GAP)
    spans = [(min(c), max(c)) for c in clusters]
    col_lefts = [lo - COLUMN_LEFT_PAD for lo, _ in spans]

    # Son sütunun gerçek sağ ucu: metin satırları; taramada OCR'ın atladığı kelimeler için
    # mürekkep blokları da (ör. harekeli Arapça kelimeler düşük güvenle atılır).
    # Köşe süsü sınırı büyütmesin: blok, sütundaki bir metin satırıyla aynı yükseklikte olmalı.
    def _last_x1(p: int) -> float:
        rows = [l.rect for l in body[p] if l.rect.x0 >= col_lefts[-1]]
        ink = [g.x1 for g in pages[p].graphics if pages[p].scanned and g.x0 >= col_lefts[-1]
               and any(min(g.y1, r.y1) - max(g.y0, r.y0) > 0.5 * r.height for r in rows)]
        return max([r.x1 for r in rows] + ink, default=0.0)

    last_x1 = {p: _last_x1(p) for p in pages}

    # Taramada sayfa birkaç on pt kayabilir (tek/çift sayfa): sütun solu, sayfada o sütunun
    # numarası varsa sayfanın kendi numaralarından alınır.
    page_lefts: dict[int, list[float]] = {}
    for p in pages:
        lefts = list(col_lefts)
        if pages[p].scanned:
            for i, (lo, hi) in enumerate(spans):
                xs = [l.rect.x0 for l in chosen if l.page == p and lo <= l.rect.x0 <= hi]
                if xs:
                    lefts[i] = min(xs) - COLUMN_LEFT_PAD
        page_lefts[p] = lefts

    def column_bounds(p: int) -> list[tuple[float, float]]:
        lefts = page_lefts[p]
        # sol boşluk kadar sağ boşluk; ama son sütunun metni daha sağa uzanıyorsa ona kadar
        # (taramada sayfa kayar; aynalanmış sayfada sağ boşluk sol boşluğa eşit değildir)
        right_edge = max(pages[p].rect.width - lefts[0], last_x1[p] + 1)
        return [(x, lefts[i + 1] if i + 1 < len(lefts) else right_edge)
                for i, x in enumerate(lefts)]

    def column_of(p: int, rect: pymupdf.Rect, by_left: bool = False) -> int | None:
        cx = rect.x0 if by_left or rect.width >= 200 else (rect.x0 + rect.x1) / 2
        for i, (x0, x1) in enumerate(column_bounds(p)):
            if x0 <= cx < x1:
                return i
        return None

    def on_number_span(line: Line) -> bool:
        return any(lo - ANCHOR_X_TOL <= line.rect.x0 <= hi + ANCHOR_X_TOL for lo, hi in spans)

    def leftmost(p: int, line: Line, col: int) -> bool:
        """Numaranın solunda, aynı sütunda ve aynı yükseklikte başka metin olmamalı."""
        x0 = column_bounds(p)[col][0]
        for other in body[p]:
            if other is line or other.rect.x1 > line.rect.x0 + 1 or other.rect.x0 < x0:
                continue
            overlap = min(other.rect.y1, line.rect.y1) - max(other.rect.y0, line.rect.y0)
            if overlap > 0.5 * line.rect.height:
                return False
        return True

    chosen_set = set(map(id, chosen))
    anchors: list[tuple[int, int, float, str, Line]] = []
    for p in sorted(pages):
        for l in body[p]:
            if l.bold and HEADER_RE.match(l.text):
                col = column_of(p, l.rect)
                if col is not None:
                    anchors.append((p, col, l.rect.y0, "H", l))
            elif id(l) in chosen_set and on_number_span(l):
                col = column_of(p, l.rect, by_left=True)
                if col is not None and leftmost(p, l, col):
                    anchors.append((p, col, l.rect.y0, "Q", l))
    anchors.sort(key=lambda a: (a[0], a[1], a[2]))

    # Ders başlığı, ancak ardından 1 numaralı soru geliyorsa geçerlidir (kapak içindekiler elenir)
    valid = []
    for i, a in enumerate(anchors):
        if a[3] == "H":
            nxt = anchors[i + 1] if i + 1 < len(anchors) else None
            if nxt is None or nxt[3] != "Q" or _qnum(nxt[4]) != 1:
                continue
        valid.append(a)
    anchors = valid

    # Başlıksız belgede tek başına duran "1." ve hemen ardından yine "1." geliyorsa ilki sahte
    # çapadır (ör. kapaktaki büyük rakam). Atlanır ve uyarı yazılır (sessiz kayıp olmaz).
    kept = []
    for i, a in enumerate(anchors):
        nxt = anchors[i + 1] if i + 1 < len(anchors) else None
        prev = kept[-1] if kept else None
        lone_one = (a[3] == "Q" and _qnum(a[4]) == 1 and nxt is not None and nxt[3] == "Q"
                    and _qnum(nxt[4]) == 1 and (prev is None or prev[3] == "Q"))
        if lone_one:
            warnings.append(f"s{a[0] + 1}: tek başına '1.' çapası atlandı: {a[4].text[:30]!r}")
            continue
        kept.append(a)
    anchors = kept

    anchored = {a[0] for a in anchors}
    for p in pages:
        if p not in anchored:
            kinds[p] = "no_questions"
    page_list = [p for p in sorted(pages) if p in anchored]

    # 4) Sayfa öğeleri (bant içindeki metin + grafik; sütun ayıracı hariç)
    def page_items(p: int) -> list[tuple[pymupdf.Rect, str, Line | None]]:
        top, bottom = bands[p]
        items: list[tuple[pymupdf.Rect, str, Line | None]] = [(l.rect, l.text, l) for l in body[p]]
        # Kesik sütun ayıracı: aynı x'te dikey dizilmiş çok sayıda küçük parça.
        dashes: dict[int, list[pymupdf.Rect]] = defaultdict(list)
        for r in pages[p].graphics:
            if r.width <= DASH_MAX and r.height <= DASH_MAX:
                dashes[round((r.x0 + r.x1) / 2)].append(r)
        dashed = set()
        for cx in dashes:
            col = [r for d in (cx - 1, cx, cx + 1) for r in dashes.get(d, [])]
            if (len(col) >= DASH_MIN_COUNT
                    and max(r.y1 for r in col) - min(r.y0 for r in col) > 0.5 * (bottom - top)):
                dashed.update(id(r) for r in dashes[cx])
        for r in pages[p].graphics:
            if id(r) in dashed:
                continue
            if (gsig(r) in background or (p, gsig(r)) in roaming
                    or any(st.contains(r) for st in stamp_rects[p])):
                continue
            if r.width <= SEPARATOR_MAX_W and r.height > 0.5 * (bottom - top):
                continue
            items.append((r, "", None))
        return [it for it in items
                if not it[0].is_empty and it[0].y0 >= top - 1 and it[0].y1 <= bottom + 1]

    items = {p: page_items(p) for p in page_list}

    # Tam genişlikli sorularca tüketilmiş alanlar: sağdaki sütun işlenirken yeniden sayılmaz.
    consumed: dict[int, list[pymupdf.Rect]] = defaultdict(list)

    def wide_span(p: int, col: int, y0: float, y1: float) -> tuple[float, float] | None:
        """Bölgedeki satırlar sütun sınırını aşıyorsa ve sağda aynı yükseklikte çapa yoksa
        bölge sayfa genişliğine yayılır (ör. tek sütunlu sayfa)."""
        cols = column_bounds(p)
        x0, x1 = cols[col]
        if col == len(cols) - 1:
            return None
        crosses = any(y0 <= l.rect.y0 < y1 and x0 <= l.rect.x0 < x1 and l.rect.x1 > x1 + WIDE_TOL
                      for l in body[p])
        blocked = any(a[0] == p and a[1] > col and y0 <= a[2] < y1 for a in anchors)
        return (x0, cols[-1][1]) if crosses and not blocked else None

    def belongs(p: int, r: pymupdf.Rect, line: Line | None, x0: float, x1: float) -> bool:
        """Metin: merkezi aralıktaysa. Grafik: büyük kısmı aralıktaysa ve sayfa kenar
        boşluğuna taşmıyorsa (sütunlara yayılan / kenardan taşan süslemeler elenir)."""
        cx = (r.x0 + r.x1) / 2
        if not x0 <= cx < x1:
            return False
        if line is not None or r.width < 1:
            return True
        cols = column_bounds(p)
        if r.x0 < cols[0][0] - 2 or r.x1 > cols[-1][1] + 2:
            return False
        inside = max(0.0, min(r.x1, x1) - max(r.x0, x0))
        return inside >= GRAPHIC_CONTAIN * r.width

    def region(p: int, col: int, y0: float, y1: float,
               xr: tuple[float, float] | None = None) -> Fragment | None:
        x0, x1 = xr or column_bounds(p)[col]
        rect = pymupdf.Rect()
        texts: list[tuple[float, float, str]] = []
        members: list[tuple[pymupdf.Rect, str]] = []
        n, ocr = 0, False
        for r, t, ln in items[p]:
            cy, cx = (r.y0 + r.y1) / 2, (r.x0 + r.x1) / 2
            if any(c.contains(pymupdf.Point(cx, cy)) for c in consumed[p]):
                continue
            if y0 <= cy < y1 and belongs(p, r, ln, x0, x1):
                rect |= r
                n += 1
                members.append((r, t))
                if t:
                    texts.append((round(r.y0), r.x0, t))
                ocr = ocr or (ln is not None and ln.font == "ocr")
        if rect.is_empty:
            return None
        trailing = _trailing(members)
        # Kenar boşluğu bölge sınırını aşmaz: komşu bölgelerle kesişme olmaz.
        rect = (rect + (-CROP_PAD, -CROP_PAD, CROP_PAD, CROP_PAD)) & pymupdf.Rect(x0, y0, x1, y1)
        return Fragment(p, rect, "\n".join(t for *_, t in sorted(texts)), n, ocr=ocr, trailing=trailing)

    def chain_top(p: int, col: int, line: Line, floor: float, any_same_row: bool = False,
                  xr: tuple[float, float] | None = None) -> float:
        """Satıra dikey olarak bitişik öğeleri (integral sınırı, kutu çerçevesi) yukarı izler.
        any_same_row: satırla aynı yükseklikteki büyük öğeler de katılır (yönergeyi saran kutu).
        xr: tam genişlikli soruda yatay aralık (kesir payı sağ sütun sınırına düşebilir)."""
        x0, x1 = xr or column_bounds(p)[col]
        above = sorted(
            (r for r, _, ln in items[p] if belongs(p, r, ln, x0, x1) and floor <= r.y0 < line.rect.y0),
            key=lambda r: -r.y1,
        )
        top = line.rect.y0
        h = line.rect.height
        limit = line.rect.y0 - MAX_CLIMB_LINES * h
        for r in above:
            # Satırla aynı yükseklikteki öğe (integral işareti, yönergeyi saran kutu) ya da
            # küçük öğe (integral sınırı) katılır; büyük bir kutunun yalnızca kenarı değmesi yetmez.
            same_row = r.y1 > line.rect.y0 + 0.25 * h and (
                any_same_row or r.height <= SAME_ROW_MAX_LINES * h)
            small = r.height <= SMALL_ITEM_LINES * h
            if r.y1 >= top - TOUCH_GAP and r.y0 >= limit and (same_row or small):
                top = min(top, r.y0)
        return top - 0.5

    def group_lines(p: int, col: int, y0: float, y1: float,
                    xr: tuple[float, float] | None = None) -> list[Line]:
        x0, x1 = xr or column_bounds(p)[col]
        return sorted(
            (l for r, t, l in items[p] if l is not None and _is_group(t)
             and y0 <= r.y0 < y1 and x0 <= (r.x0 + r.x1) / 2 < x1),
            key=lambda l: l.rect.y0,
        )

    # 5) Bölgeler (okuma sırası: sayfa → sütun → y)
    sections: list[Section] = []
    questions: list[Question] = []
    owner: Section | Question | None = None
    open_instructions: list[Fragment] = []

    def add_piece(p: int, col: int, y0: float, y1: float, to, continuation: bool,
                  xr: tuple[float, float] | None = None) -> None:
        """[y0, y1) aralığını sahibine ekler; içindeki ortak yönergeyi ayırır."""
        for gl in group_lines(p, col, y0, y1, xr):
            gy = chain_top(p, col, gl, y0, any_same_row=True)
            add_piece(p, col, y0, gy, to, continuation, xr)
            frag = region(p, col, gy, y1, xr)
            if frag:
                m = GROUP_RE.search(gl.text) or GROUP_RE.search(frag.text.replace("\n", " "))
                if m:
                    frag.first, frag.last = int(m.group(1)), int(m.group(2))
                else:
                    frag.digits = "".join(c for c in gl.text.translate(ARABIC_DIGITS) if c.isdigit())
                open_instructions.append(frag)
            return
        frag = region(p, col, y0, y1, xr)
        if frag is None:
            return
        if isinstance(to, Question):
            if continuation and is_complete(to):
                warnings.append(f"s{p + 1}: sahipsiz içerik atlandı: {frag.text[:40]!r}")
            else:
                to.parts.append(frag)
        elif to is None and continuation:
            warnings.append(f"s{p + 1}: sahipsiz içerik atlandı: {frag.text[:40]!r}")
        # Bölüm başlığı bölgesi (başlık kutusu) soruya ait değildir; atlanır.

    def new_section(code: str, name: str, p: int, explicit: bool) -> Section:
        sec = Section(code, name, p, explicit)
        sections.append(sec)
        return sec

    def column_tops(p: int, col: int) -> tuple[list, list[float]]:
        col_anchors = [a for a in anchors if a[0] == p and a[1] == col]
        tops, floor = [], bands[p][0]
        floors = []
        for a in col_anchors:
            floors.append(floor)
            tops.append(chain_top(p, col, a[4], floor))
            floor = a[4].rect.y1
        # Tam genişlikli soru: üst sınır geniş aralıkta yeniden izlenir.
        for i, a in enumerate(col_anchors):
            if a[3] != "Q":
                continue
            y_end = tops[i + 1] if i + 1 < len(col_anchors) else bands[p][1]
            xr = wide_span(p, col, tops[i], y_end)
            if xr:
                tops[i] = min(tops[i], chain_top(p, col, a[4], floors[i], xr=xr))
        return col_anchors, tops

    def page_slabs(p: int) -> list[tuple[float, float, tuple | str | None]]:
        """Sayfayı yatay bantlara böler: tam genişlikli soru sütunları keser. Okuma sırası
        bant → sütun → y olur (üstte iki sütun, altta geniş soru düzeni)."""
        top, bottom = bands[p]
        wides = []
        for col in range(len(col_lefts) - 1):
            col_anchors, tops = column_tops(p, col)
            for i, a in enumerate(col_anchors):
                y, y_end = tops[i], (tops[i + 1] if i + 1 < len(col_anchors) else bottom)
                if a[3] == "Q" and wide_span(p, col, y, y_end):
                    wides.append((y, y_end, a))
        slabs, y = [], top
        for w0, w1, a in sorted(wides, key=lambda w: w[0]):
            if w0 < y:  # üst üste binen geniş bölge: bölme, eski sırayı koru
                return [(top, bottom, "all")]
            if w0 > y:
                slabs.append((y, w0, None))
            slabs.append((w0, w1, a))
            y = w1
        if y < bottom:
            slabs.append((y, bottom, None))
        # Her çapa tam olarak bir banda düşmeli; düşmeyen varsa (ör. geniş sorunun solundaki
        # sütunda çapa) bölme yapılmaz, sessiz kayıp olmasın.
        for col in range(len(col_lefts)):
            col_anchors, tops = column_tops(p, col)
            for a, t in zip(col_anchors, tops):
                if not any(w is a or (w is None and s0 <= t < s1) for s0, s1, w in slabs):
                    return [(top, bottom, "all")]
        return slabs

    current: Section | None = None
    implicit_count = 0
    for p in page_list:
        for s0, s1, wide in page_slabs(p):
            for col in range(len(col_lefts)):
                col_anchors, tops = column_tops(p, col)
                if wide == "all":  # bantlara bölünemeyen sayfa: eski davranış
                    keep = list(range(len(col_anchors)))
                elif wide:
                    keep = [i for i, a in enumerate(col_anchors) if a is wide]
                    if not keep:
                        continue
                else:
                    keep = [i for i in range(len(col_anchors)) if s0 <= tops[i] < s1]
                col_anchors, tops = [col_anchors[i] for i in keep], [tops[i] for i in keep]
                if not wide or wide == "all":
                    add_piece(p, col, s0, tops[0] if tops else s1, owner, continuation=True)
                for i, (_, _, _, kind, line) in enumerate(col_anchors):
                    y, y_end = tops[i], (tops[i + 1] if i + 1 < len(col_anchors) else s1)
                    if kind == "H":
                        m = HEADER_RE.match(line.text)
                        current = new_section(m.group(1), _header_name(m.group(2), line, body[p]), p, True)
                        owner = current
                        add_piece(p, col, y, y_end, owner, continuation=False)
                        continue
                    num = _qnum(line)
                    prev_num = questions[-1].number if questions and questions[-1].section is current else 0
                    fresh_explicit = current is not None and current.explicit and prev_num == 0
                    if current is None or (num == 1 and prev_num > 0 and not fresh_explicit):
                        implicit_count += 1
                        current = new_section(f"{implicit_count:02d}", f"Bölüm {implicit_count}", p, False)
                    q = Question(current, num, line)
                    questions.append(q)
                    owner = q
                    xr = wide_span(p, col, y, y_end) if wide is not None else None
                    earlier = list(open_instructions)  # sorunun kendi bölgesinden ayrılan yönerge ona ait değil
                    add_piece(p, col, y, y_end, owner, continuation=False, xr=xr)
                    if xr:
                        consumed[p].append(pymupdf.Rect(column_bounds(p)[col][1], y, xr[1], y_end))
                    qp = q.parts[0].page if q.parts else p
                    for ins in earlier:
                        if ins.first is None:
                            _resolve_group(ins, num, qp)
                        if ins.uncertain_page is not None:
                            # Aralık bilinmiyor: ilk sorunun sayfasındakilere eklenir, sonraki
                            # sayfadakiler de incelemeye gider (yönerge oraya uzanabilir).
                            if qp == ins.uncertain_page:
                                q.instruction = ins
                            if qp <= ins.uncertain_page + 1:
                                q.shared_doubt = True
                        elif ins.first <= num <= ins.last:
                            q.instruction = ins
                    open_instructions[:] = [
                        ins for ins in open_instructions
                        if ins.first is None or (qp <= ins.uncertain_page + 1 if ins.uncertain_page is not None else num < ins.last)]

    return DocumentResult(sections, questions, kinds, warnings)


def _is_group(text: str) -> bool:
    return bool(GROUP_RE.search(text) or GROUP_AR_RE.search(text))


def _resolve_group(ins: Fragment, first: int, page: int) -> None:
    """Osmanlıca yönergenin aralığını çözer: yönergeden sonraki ilk soru `first`; rakamları
    satırdakilerle (sırasız) birebir aynı olan first..first+k-1 aralığı seçilir
    ("٢. سؤاللرى … ٨ ٧٢ و" → 27, 28). Bulunamazsa aralık belirsiz işaretlenir."""
    want = sorted(ins.digits or "")
    for k in range(2, GROUP_MAX + 1):
        if sorted("".join(str(n) for n in range(first, first + k))) == want:
            ins.first, ins.last = first, first + k - 1
            return
    ins.first, ins.last, ins.uncertain_page = first, first, page


def _trailing(members: list[tuple[pymupdf.Rect, str]]) -> bool:
    """Son şık satırından sonra kopuk içerik var mı (ör. sonraki sorunun yönergesi)?
    - Son şık satırı yalnızca etiketse ("D)", "C) D)") şıklar şekildir; alttaki şekil şıkka aittir.
    - Son şıkka satır boşluğundan az aralıkla bağlanan öğeler şıkka aittir.
    - İnce öğeler (kesik çizgi, ayıraç) sayılmaz."""
    opts = [(r, t) for r, t in members if t and OPTION_RE.search(t)]
    if not opts:
        return False
    last, text = max(opts, key=lambda m: m[0].y0)
    if not OPTION_RE.sub("", text).strip():
        return False
    h = last.height
    bottom = max(r.y1 for r, _ in members if r.y0 <= last.y1)
    below = [m for m in members if m[0].y0 > last.y1 and min(m[0].width, m[0].height) > DASH_MAX]
    for r, _ in sorted(below, key=lambda m: m[0].y0):
        if r.y0 - bottom > TRAIL_GAP_LINES * h:
            return True
        bottom = max(bottom, r.y1)
    return False


def _header_name(name: str, line: Line, body: list[Line]) -> str:
    """İki satıra bölünmüş başlığı birleştirir ("(533) SEÇMELİ PEYGAMBERİMİZİN" + "HAY. – 3")."""
    for other in body:
        if (other is not line and other.bold and abs(other.size - line.size) < 0.3
                and 0 < other.rect.y0 - line.rect.y0 < line.size * 1.8
                and other.rect.x0 < line.rect.x1 and other.rect.x1 > line.rect.x0
                and not QNUM_RE.match(other.text) and not GROUP_RE.search(other.text)):
            name = f"{name} {other.text}"
            break
    return re.sub(r"\s+", " ", name).strip()
