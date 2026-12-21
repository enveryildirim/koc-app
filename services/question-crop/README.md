# question-crop (soru bulucu)

Kesme ekranına (`CropStudio`) soru kutusu öneren Python motoru. Sunucuda ayrı süreç olarak çalışır:

```bash
question-crop --json <pdf>   # stdout: {version, pages, issues, questions: [{number, answer, parts, instruction, flags, review}]}
```

Kutular sayfanın görüntülenen hâline göre 0–1 oranlıdır (sayfa döndürmesi dahil, pdf.js ile aynı); sayfa 1 tabanlıdır.

- **Kaynak:** ayrı `question_crop` deposu, commit `8ccf594`. Bu klasör onun kopyasıdır: kural değişikliği orada yapılır, ölçülür (`bench/`) ve buraya kopyalanır. Burada elle düzenlemeyin.
- **Bağımlılıklar:** Python ≥ 3.11, PyMuPDF, numpy; taranmış PDF için Tesseract (`tur`, `ara`, `osd`). Docker imajında kurulur.
- **Lisans:** PyMuPDF AGPL-3.0 lisanslıdır. DersTakip'in ağ üzerinden hizmet vermesi nedeniyle yayına almadan önce lisans kararı verilmelidir (AGPL yükümlülükleri ya da Artifex ticari lisansı).
- **Yerelde:** `uv venv .venv && uv pip install -e services/question-crop`, sonra `.env` içine `QUESTION_CROP_CMD=<.venv/bin/question-crop yolu>`. Ayarlı değilse kesme ekranı yalnızca tarayıcıdaki basit bulmayı kullanır.
