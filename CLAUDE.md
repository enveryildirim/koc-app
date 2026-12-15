# Proje kuralları

Mimari kurallar için [ARCHITECTURE.md](ARCHITECTURE.md), ürün haritası için [KROKI.md](KROKI.md), yayın adımları için [DEPLOY.md](DEPLOY.md).

## Sürüm: her main gönderiminde güncellenir

`main` dalına yapılan her gönderimde (`git push origin main`) sürüm aynı gönderim içinde yükseltilir. Sürüm `package.json` dosyasındaki `version` alanıdır. Kurum panelinin kenar çubuğunda `v…` olarak görünür; böylece hangi sürümün yayında olduğu ekrandan anlaşılır.

**Hangi kısım yükselir.** Sürüm `0.MINOR.PATCH` biçimindedir. Gönderilen commitlerin en büyüğüne bakılır:

| Gönderimde ne var | Yükselen | Örnek |
|---|---|---|
| Yeni özellik ya da ekran, yeni migration, kullanıcının iş akışını değiştiren düzenleme | MINOR, PATCH sıfırlanır | 0.1.0 → 0.2.0 |
| Yalnızca hata düzeltmesi, metin, görünüm ya da küçük iyileştirme | PATCH | 0.2.0 → 0.2.1 |
| Yalnızca belge, test ya da geliştirici aracı (uygulama davranışı değişmiyor) | Yükseltilmez | — |

1.0.0 ve sonrası (MAJOR) yalnızca kullanıcının kararıyla yükselir.

**Nasıl yapılır.**

1. Gönderimden önce son gönderimden bu yana yapılan commitlere bakın: `git log origin/main..main --oneline`. Yükseltilecek kısmı tablodan seçin.
2. `npm version <minor|patch> --no-git-tag-version` komutunu çalıştırın. Bu komut `package.json` ve `package-lock.json` dosyalarını birlikte günceller.
3. Değişikliği ayrı bir commit olarak gönderimin son commit'i yapın. Commit mesajı `Sürüm 0.2.0` biçiminde olsun, gövdede gönderimin kısa özeti yer alsın.
4. Sürüm commit'ine etiket koyun: `git tag -a v0.2.0 -m "Sürüm 0.2.0"`. Gönderimi `git push origin main --follow-tags` ile yapın. Dokploy'da geri dönüş ve hangi kodun yayında olduğunun takibi bu etiketle yapılır.

Gönderimi kullanıcı yapıyorsa, sürümü yükseltmek gönderimi hazırlayanın işidir. Gönderimden önce kullanıcıya hangi sürüme çıkıldığı söylenir.
