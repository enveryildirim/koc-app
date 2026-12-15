# Proje kuralları

Bütün kurallar [CLAUDE.md](CLAUDE.md) dosyasındadır. Çalışmaya başlamadan önce okuyun. Kısaca:

- **Sürüm:** `main` dalına yapılan her gönderimde `package.json` sürümü aynı gönderimde yükseltilir.
  - Yeni özellik ya da migration varsa MINOR, yalnızca düzeltme varsa PATCH yükselir.
  - Sürüm ayrı bir commit olarak yapılır ve `v<sürüm>` etiketiyle gönderilir.
  - Ayrıntılar CLAUDE.md'nin "Sürüm" bölümünde.
- Mimari kurallar [ARCHITECTURE.md](ARCHITECTURE.md), ürün haritası [KROKI.md](KROKI.md), yayın adımları [DEPLOY.md](DEPLOY.md) dosyasındadır.
