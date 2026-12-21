/** poc/engine/constants.py birebir karşılığı (port eşdeğerliği için tek kaynak). Elle değiştirmeyin; önce Python'u değiştirip `.venv/bin/python poc/gen_constants_ts.py` çalıştırın. */

// Eşikleme (binarize)
export const BINARIZE_WIN_DIV = 16;
export const BINARIZE_MIN_HALF = 8;
export const BINARIZE_MEAN_FACTOR = 0.72;
export const BINARIZE_MAX_GRAY = 150.0;

// Köşe işareti tespiti (find_markers)
export const MARKER_MIN_AREA_RATIO = 0.0002;
export const MARKER_MAX_AREA_RATIO = 0.02;
export const MARKER_ASPECT_MAX = 1.85; // kovaryans özdeğerlerinden uzama (dönmeden bağımsız)
export const MARKER_SOLIDITY_MIN = 0.85; // alan / (12·√det Σ); paralelkenar 1
export const MARKER_SOLIDITY_MAX = 1.2;
export const MARKER_MAX_CANDIDATES = 20;

// Dörtgen geometrisi doğrulaması
export const QUAD_MIN_EDGE_RATIO = 0.25;
export const QUAD_OPP_EDGE_MAX_RATIO = 2.4;
export const QUAD_ASPECT_MIN = 1.0;
export const QUAD_ASPECT_MAX = 2.4;
export const QUAD_COARSE_SIZE_MIN = 0.45;
export const QUAD_COARSE_SIZE_MAX = 1.95;
export const QUAD_PROJ_AREA_MIN = 0.50;
export const QUAD_PROJ_AREA_MAX = 1.65;
export const QUAD_ORIENT_BONUS = 10.0;
export const QUAD_MARKER_IN_SCALE = 0.65;
export const QUAD_MARKER_MIN_IN_FILL = 0.85;
export const QUAD_MARKER_QUIET_OFFSET_MM = 1.5;
export const QUAD_MARKER_MAX_OUT_DARK = 0.10;

// Yön, sürüm ve sınav kodu işareti örnekleme
export const SQUARE_STEPS = 7;
export const ORIENT_FILL_T = 0.6;
export const VERSION_FILL_T = 0.6;
// 1a-7: sürüm/yön marjı. Sürüm: dolu (≥ VERSION_FILL_T) tam bir işaret, diğerleri ≤ VERSION_CLEAR_T.
// Yön: en iyi aday ile ikinci aday arasında en az ORIENT_MARGIN fark (kimlik şeridi hücresi bir
// yön adayına ≤ 0,71 doluluk verebilir; bkz. bench/reports/faz1a7-*).
export const VERSION_CLEAR_T = 0.3;
export const ORIENT_MARGIN = 0.25;
// Düzen kapısı: doğrulanamayan soru satırı oranı bunu aşarsa düzen kâğıda uymuyor (ör. v1'de leke → v2);
// geçerli formlarda ≤ 0,042, yanlış düzende 0,74–0,88 ölçüldü.
export const LAYOUT_UNALIGNED_MAX = 0.5;
export const FORM_CODE_MARK_FILL_T = 0.6;
export const MARK_SAMPLE_SCALE = 0.3;

// QR okuma (read_form_code)
export const QR_PADDING_MM = 4.5;
export const QR_SCALE = 6;
export const QR_RETRY_PADDING_MM = 6.0;
export const QR_RETRY_SCALE = 8;
export const QR_STRETCH_LO_PCT = 5.0;
export const QR_STRETCH_HI_PCT = 95.0;
export const QR_STRETCH_MIN_RANGE = 10.0;
// 1a-12 QR şablon doğrulaması: jsQR okuyamazsa beklenen sınavın g/n/p matrisleri modül modül karşılaştırılır.
// Eşik: iki farklı şablonun veri modülü uyumu en çok 0,866 (tek karakter farklı kod, 362 bin çift), modlar arası 0,833.
export const QR_TEMPLATE_MIN = 0.92;
export const QR_TEMPLATE_MARGIN = 0.05;

// Fotoğraf kalite kontrolü (photo_quality_hint)
export const MIN_SCALE_PX_PER_MM = 2.0;
export const CORNER_CONTRAST_MIN = 35.0;
export const CORNER_MIN_CLEAR = 3;
export const CORNER_EDGE_OFFSET_MM = 1.5;
export const CORNER_PLATEAU_OFFSET_MM = 2.5;
export const CORNER_EDGE_SHARP_OFFSET_MM = 0.75;
export const CORNER_SHARPNESS_MIN = 0.65;
// 1a-14a: hareket bulanıklığı tek yönlüdür; köşe yatay VE dikey kenarda keskin olmalı (geçerli setlerde en düşük 0,872).
export const CORNER_AXIS_SHARPNESS_MIN = 0.8;

// Baloncuk ve kimlik şeridi ölçümü (scan_form)
export const BUBBLE_MARK_T = 0.45;
export const BUBBLE_UNSURE_T = 0.25;
export const BUBBLE_RADIUS_FACTOR = 0.62;
export const BUBBLE_STEPS = 9;
export const ID_CELL_FILL_T = 0.5;
export const ID_CELL_SAMPLE_SCALE = 0.3;

// Satır bazlı baskı halkası merkez hizalaması (scan_form)
export const ALIGN_OUTER_OFFSET_MM = 0.55;
export const ALIGN_BORDER_BAND_MM = 0.15;
export const ALIGN_ANGLES = 8;
export const ALIGN_ANGLE_MIN_DIFF = 12.0;
export const ALIGN_MIN_RING_ANGLES = 6;
export const ALIGN_MIN_BUBBLES = 2;
export const ALIGN_COARSE_RANGE = 2;
export const ALIGN_COARSE_STEP_MM = 0.5;
export const ALIGN_FINE_STEP_MM = 0.25;
export const ALIGN_MAX_SHIFT_MM = 1.5;
export const ALIGN_MIN_GAIN = 15.0;
export const ALIGN_TRACK_FALLBACK_SCORE = 40.0;
export const ALIGN_NEW_COLUMN_DX_MM = 5.0;
export const ALIGN_NEW_COLUMN_DY_MM = 15.0;
export const ALIGN_ANCHOR_WINDOW = 0.45; // çapa araması: tahmin ± satır/şık aralığının bu katı (< 0,5)
export const ALIGN_ANCHOR_PROBE_ROWS = 4;
export const ALIGN_ANCHOR_PROBE_MAX = 2;
export const ALIGN_FIELD_MAX_DIST_MM = 40.0; // kimlik alanı kayması için kullanılan satırların en uzak dikey mesafesi

// Silik iz tespiti (has_light_mark)
export const LIGHT_RING_DIST = 1.35;
export const LIGHT_CORE_DISTS = [0.43, 0.64] as const;
export const LIGHT_MIN_RING = 12;
export const LIGHT_MIN_DIFF = 22.0;
export const LIGHT_PAPER_FACTOR = 0.14;
export const LIGHT_SECTOR_MIN_HITS = 4;
export const LIGHT_MIN_SECTORS = 3;

// Satır içi göreli iz: kısmi kenar izi ve şıkkın etrafına çizilen halka (read_photo)
export const REL_ANGLES = 16;
export const REL_MIN_BUBBLES = 3;
export const REL_INNER_DIST = 0.72;
export const REL_OUTER_DISTS = [1.2, 1.4] as const;
export const REL_INNER_MIN_ANGLES = 3;
export const REL_OUTER_MIN_ANGLES = 7;
