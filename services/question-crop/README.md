# question-crop (soru bulucu)

Kesme ekranına (`CropStudio`) soru kutusu öneren Python motoru. Sunucuda ayrı süreç olarak çalışır:

```bash
question-crop --json <pdf>   # stdout: {version, pages, issues, questions: [{number, answer, parts, instruction, flags, review}]}
```

Kutular sayfanın görüntülenen hâline göre 0–1 oranlıdır (sayfa döndürmesi dahil, pdf.js ile aynı); sayfa 1 tabanlıdır.

- **Kaynak:** ayrı `question_crop` deposu, commit `8ccf594`. Bu klasör onun kopyasıdır: kural değişikliği orada yapılır, ölçülür (`bench/`) ve buraya kopyalanır. Burada elle düzenlemeyin.
- **Bağımlılıklar:** Python ≥ 3.11, PyMuPDF, numpy; taranmış PDF için Tesseract (`tur`, `ara`, `osd`). Docker imajında kurulur.
- **Lisans:** bu klasör (soru bulucu) GNU AGPL-3.0 ile lisanslıdır (`LICENSE`), çünkü AGPL-3.0 lisanslı PyMuPDF'i kullanır. Copyright (C) 2026 question_crop katkıcıları. AGPL gereği uygulamayı ağ üzerinden kullananlara kaynak kodu sunulur: uygulamadaki "Kaynak kodu" bağlantısı bu depoyu gösterir. DersTakip'in geri kalanı ayrı süreç olarak çağırdığı için bu lisansın kapsamına alınmamıştır.
- **Yerelde:** `uv venv .venv && uv pip install -e services/question-crop`, sonra `.env` içine `QUESTION_CROP_CMD=<.venv/bin/question-crop yolu>`. Ayarlı değilse kesme ekranı yalnızca tarayıcıdaki basit bulmayı kullanır.
