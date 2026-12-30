# Yayına alma (Dokploy)

DersTakip'i bir sunucuda **Dokploy** ile yayınlama rehberi: hazırlık, ilk kurulum, güncelleme, yedek ve sorun giderme.

> **Durum (25 Kasım 2026):** Bölüm 2'deki maddelerin hepsi yapıldı. Üretim kipinde (`NODE_ENV=production`, standalone sunucu) yerelde denendi: anahtarsız / kısa anahtarla açılmama, güvenli çerez, demo ve kayıt kapalı, sağlık kontrolü, istek sınırları, güvenlik başlıkları, boş veritabanına `migrate deploy`, yedek betiği. Docker imajı henüz derlenip denenmedi (yerelde Docker çalışmıyordu); ilk Dokploy dağıtımında günlükleri izleyin.

---

## 1. Genel yapı

```
İnternet ──HTTPS──> Traefik (Dokploy) ──:3000──> derstakip container (Next.js, tek kopya)
                                                     ├── PostgreSQL 16 (Dokploy servisi: derstakip-db)
                                                     └── /app/data/storage (adlandırılmış volume: derstakip-data)
                                                           └── kesim görselleri, kaynak PDF'ler, optik arşivi
```

- **Tek container, tek kopya.** Veritabanı **PostgreSQL 16** (Dokploy'da ayrı servis). Dosyalar, hız sınırı sayaçları ve arka plan işleri yerel disk/bellekte olduğu için uygulama yine tek kopya (replica) çalıştırılır.
- **Kalıcı dosyalar volume'da** (`/app/data/storage`). Container silinip yeniden kurulsa da görseller ve PDF'ler kalır.
- **HTTPS** Dokploy'un Traefik'i ve Let's Encrypt ile sağlanır; uygulama yalnızca 3000 portunu dinler.

---

## 2. Yayından önce koddaki değişiklikler

Kontrol listesi. Her madde bittiğinde `[x]` yapın.

**Zorunlu**

- [x] **2.1 `AUTH_SECRET` zorunlu.**
  - Bugün tanımlı değilse oturumlar `"dev-secret"` ile imzalanıyor (`src/modules/identity/internal/session.ts`). Bu, yayında herkesin oturum sahteleyebilmesi demek.
  - Üretimde değişken yoksa ya da kısaysa (32 karakterden az) uygulama açılmamalı.
- [x] **2.2 Güvenli çerez.** Oturum çerezi üretimde `secure: true` (yalnızca HTTPS).
- [x] **2.3 Demo kapalı.**
  - Ana sayfa ve giriş ekranından demo erişimi kaldırıldı.
  - Üretimde `prisma db seed` çalıştırılmaz.
- [x] **2.4 Hesap ve kurum açma.**
  - Hesapları ve kurumları platform yöneticisi `/admin` panelinden açar. Eski `/kayit` adresi giriş ekranına yönlenir.
- [x] **2.5 Dockerfile ve `.dockerignore`.**
  - `next.config.ts`'de `output: "standalone"`.
  - Çok aşamalı imaj (Debian tabanlı `node:22-slim`; sharp ve Prisma için).
  - Prisma CLI imajda kalır (açılışta migration çalışır).
  - `.env`, `prisma/*.db`, `storage/`, `notes/`, `.next*` imaja girmez.
- [x] **2.6 Prisma Migrate.**
  - Geliştirmede `prisma db push` kullanıldı. Yayında şema değişiklikleri kayıtlı migration'larla yapılır.
  - Mevcut şemadan başlangıç migration'ı çıkarılır (`prisma/migrations/0_init`).
  - Container açılırken önce `prisma migrate deploy`, sonra sunucu çalışır.
  - Geliştiriciler bundan sonra şema değiştirince `prisma migrate dev --name <ad>` kullanır.
- [x] **2.7 Sağlık kontrolü.**
  - `GET /api/health`: veritabanına basit bir sorgu atar; sorun yoksa `200 {"ok":true}`, yoksa `503`.
- [x] **2.8 Veritabanı yedeği:** PostgreSQL'e geçildiği için eski SQLite `VACUUM INTO` betiği (`db:backup`) kaldırıldı; yedekleme şimdilik ertelenmiştir (ileride Dokploy'un PostgreSQL → S3 yedeğiyle kurulabilir).

**Kısa sürede**

- [x] **2.9 İstek sınırı:** girişe (şifre deneme) ve `/api/mcp`'ye.
- [x] **2.10 Güvenlik başlıkları:** `X-Content-Type-Options`, `Referrer-Policy`, `X-Frame-Options`.
- [x] **2.11 Oturum iptali:** kurum panelindeki "Tüm cihazlardan çık" bütün hesap oturumlarını kapatır (`User.sessionVersion`).
- [ ] **2.12 Yükleme sınırı (Traefik):** uygulama 200 MB'tan büyük yüklemeyi `Content-Length`'e bakarak reddeder. Ayrıca vekilde de sınır koyun: Dokploy'da uygulamanın Traefik etiketlerine `traefik.http.middlewares.derstakip-body.buffering.maxRequestBodyBytes=209715200` ekleyip bu middleware'i router'a bağlayın.

**Nerede?**

| Madde | Dosya |
|---|---|
| 2.1–2.2 | `src/modules/identity/internal/config.ts` (ayarlar), `src/instrumentation.ts` (açılış denetimi) |
| 2.3–2.4 | `src/app/giris/`, `src/app/admin/`, `src/app/api/admin/` |
| 2.5 | `Dockerfile`, `docker-entrypoint.sh`, `.dockerignore`, `next.config.ts` |
| 2.6 | `prisma/migrations/` |
| 2.7 | `src/app/api/health/route.ts` |
| 2.8 | PostgreSQL geçişinde kaldırıldı (eski SQLite `scripts/db-backup.mjs`) |
| 2.9 | `src/shared/rateLimit.ts`: giriş 15 dakikada adres başına 30, e-posta başına 10; `/api/mcp` dakikada 300, geçersiz anahtarla 10 dakikada 20. Sayaçlar bellekte (tek kopya), yeniden başlatmada sıfırlanır. Adres, `X-Forwarded-For`'daki son değerdir (Traefik'in eklediği); araya ikinci bir vekil girerse `clientIp` güncellenmeli |
| 2.10 | `next.config.ts` |
| 2.11 | `src/modules/identity/internal/session.ts`, `src/app/api/auth/logout-all/route.ts` |
| 2.12 | `src/shared/http.ts > readForm`, `LIMITS.requestMB` (`src/modules/question-bank/index.ts`) |

**Geliştiriciler için (migration düzeni)**
- Şema değişikliği: `schema.prisma`'yı düzenleyin → `npm run db:migrate -- --name <ad>`. Oluşan `prisma/migrations/<tarih>_<ad>/` klasörünü commit'leyin.
- `prisma db push` artık kullanılmaz; yayındaki veritabanı yalnızca migration'larla değişir.
- `db push` ile kurulmuş eski bir veritabanında migration geçmişi yoksa yalnızca boş ya da PostgreSQL şemasıyla birebir uyuşan bir veritabanı üzerinde çalışın.
- Yerel geliştirme için `docker compose up -d` komutu PostgreSQL 16 (`localhost:5432`, `derstakip` ve `derstakip_test`) ile DbGate arayüzünü (`http://localhost:8080`) başlatır.

---

## 3. Ön koşullar

| Ne | Not |
|---|---|
| Sunucu | Dokploy kurulu. En az 2 GB RAM (derleme sunucuda yapılacaksa); daha küçükse bölüm 9.2 |
| Alan adı | Ör. `derstakip.<kurum>.com`; A kaydı sunucunun IPv4 adresine |
| Git deposu | GitHub / GitLab / Gitea. Proje henüz bir uzak depoya gönderilmedi: önce gönderin (`git remote add origin …`, `git push`) |
| S3 alanı | Yedekler için: AWS S3, Cloudflare R2, Backblaze B2 vb. |

---

## 4. Ortam değişkenleri

Dokploy → uygulama → **Environment**.

| Değişken | Değer | Zorunlu | Açıklama |
|---|---|---|---|
| `AUTH_SECRET` | 48+ karakter rastgele | Evet | Üretmek için: `openssl rand -base64 48`. Değişirse herkesin oturumu kapanır; giriş, veli ve çözüm bağlantıları çalışmaya devam eder ama panel onları gösteremez (yenilenmeleri gerekir) |
| `DATABASE_URL` | `postgresql://kullanici:sifre@derstakip-db:5432/derstakip?connection_limit=15&pool_timeout=20` | Evet | Dokploy'daki PostgreSQL servisinin iç ağ adresi |
| `STORAGE_DIR` | `/app/data/storage` | Evet | Kesim görselleri ve kaynak dosyalar |
| `APP_URL` | `https://derstakip.<kurum>.com` | Evet | Kitapçık ve karnelere basılan çözüm QR'larının adresi. Yoksa `MCP_APP_URL`, o da yoksa isteğin adresi kullanılır |
| `MCP_APP_URL` | `https://derstakip.<kurum>.com` | Evet | Yapay zekâ bağlantısındaki adres ve onay bağlantıları |
| `APP_TIME_ZONE` | `Europe/Istanbul` | Hayır | Varsayılan zaten bu |
| `COOKIE_SECURE` | — | Hayır | Yalnızca yerelde HTTP üzerinden üretim derlemesi denerken `false`. Yayında boş bırakın |
| `AOL_WEB_BASE_URL` | — | Hayır | Yalnızca yerel denemede sahte AÖL sunucusu için. **Yayında tanımlamayın**; boşsa gerçek site (`https://aolweb.meb.gov.tr/`) kullanılır |
| `QUESTION_CROP_CMD` | `/opt/question-crop/bin/question-crop` | Hayır | Soru bulucu (kesme ekranının kutu önerileri). İmajda hazır gelir; boş bırakılırsa kesme ekranı yalnızca tarayıcıdaki basit bulmayı kullanır. **Lisans:** soru bulucunun kullandığı PyMuPDF AGPL-3.0 lisanslıdır; yayına almadan önce lisans kararı verilmeli (`services/question-crop/README.md`) |
| `SENTRY_DSN` | `http://<anahtar>@derstakip-bugsink:8000/1` | Hayır | Hata takibi (Bugsink / Sentry DSN). Yalnızca çalışma zamanında gerekir (build argümanı gerekmez). Boşsa kapalıdır. Tarayıcı hataları `/api/error-report` tünelinden iletilir; iç ağ adresi istemciye açılmaz ve `CSP` değişmez |

`AUTH_SECRET` ve diğer gizli değerleri **build argümanı olarak değil**, çalışma zamanı ortam değişkeni olarak girin; build argümanları imajın içinde kalabilir.

---

### AÖL sisteminden aktarım (notes/aol-sistem-aktarimi.md)

- **Dış bağlantı:** Sunucu `https://aolweb.meb.gov.tr` adresine HTTPS ile çıkabilmeli. Site yurt dışı ya da veri merkezi adreslerini engelliyorsa aktarım "AÖL sistemine ulaşılamadı" hatası verir. Container içinden denemek için: `node -e "fetch('https://aolweb.meb.gov.tr/ogrenci_giris.aspx').then(r=>console.log(r.status))"` (200 beklenir).
- **`AUTH_SECRET` sabit kalmalı:** AÖL şifreleri bu anahtardan türetilen anahtarla şifrelenir. Değişirse kayıtlı şifreler açılmaz ve yeniden girilmeleri gerekir.
- **Tek kopya:** Aktarım işi uygulama sürecinin belleğinde yürür. Container yeniden başlarsa süren aktarım yarıda kalır; kayıtlı bilgiler durur, aktarım yeniden başlatılır.
- **Yetki:** Platform yöneticisi `/admin` → birim → yetenekler → "AÖL sisteminden aktarım" ile yalnızca ilgili açık lise biriminde açar.

## 5. İlk kurulum (Dokploy)

**5.1 Proje, veritabanı ve uygulama**
1. Dokploy → **Create Project** → ad: *DersTakip*.
2. Proje içinde **Create Service → Database → PostgreSQL** → ad: *derstakip-db* (PostgreSQL 16).
3. Proje içinde **Create Service → Application** → ad: *derstakip*.

**5.2 Kaynak**
- **Provider:** Git sağlayıcınız → depo → dal (ör. `main`).
- **Build Type:** **Dockerfile**; Dockerfile yolu `Dockerfile`, context `.`.

**5.3 Kalıcı veri (volume)**
- **Advanced → Volumes / Mounts → Add → Volume Mount** (bind mount değil).
- Volume adı: `derstakip-data`. Mount yolu: `/app/data`. Kesim görselleri, kaynak PDF'ler ve optik arşivi `/app/data/storage` altında saklanır.

**5.4 Ortam değişkenleri**
- Bölüm 4'teki tabloyu girin.

**5.5 Alan adı ve HTTPS**
1. DNS'te A kaydı: `derstakip.<kurum>.com` → sunucu IP'si.
2. Dokploy → **Domains → Add Domain**:
   - Host: alan adınız
   - Container port: **3000**
   - HTTPS: açık
   - Certificate: **letsencrypt**

**5.6 İlk dağıtım ve platform yöneticisi**
1. **Deploy**. Açılışta migration'lar uygulanır, boş veritabanı oluşur.
2. `https://<alan adı>/api/health` → `{"ok":true}`.
3. Sunucuda Bash üzerinden ilk yönetici hesabını oluşturun. `<container>` yerine çalışan uygulama container'ının adını veya kimliğini yazın.

   ```bash
   read -rsp 'Yönetici şifresi: ' PLATFORM_ADMIN_PASSWORD
   printf '\n'
   export PLATFORM_ADMIN_PASSWORD
   docker exec -e PLATFORM_ADMIN_PASSWORD <container> node scripts/set-platform-admin.mjs admin@example.com 'Ad Soyad'
   unset PLATFORM_ADMIN_PASSWORD
   ```

   Mevcut bir hesabı platform yöneticisi olarak atamak için betiğe yalnızca hesabın e-posta adresini verin. Hesabın şifresi bir birimin davetiyle belirlendiyse betik durur; yeni şifreyi yukarıdaki gibi `PLATFORM_ADMIN_PASSWORD` ile verin.
4. `/giris` üzerinden platform yöneticisi olarak giriş yapın. `/admin` panelinde kurum ve kullanıcı hesabı açın, ardından kullanıcıya kurumda **Kurum yöneticisi** veya **Üye** rolü verin.

**5.7 Sağlık kontrolü** ([Going Production](https://docs.dokploy.com/docs/core/applications/going-production))
- Kontrol `Dockerfile` içinde tanımlıdır (`HEALTHCHECK`); Dokploy'da ayar girmek gerekmez. Farklı süreler istenirse Dokploy'un sağlık kontrolü (healthcheck) ayarına aşağıdaki girilir, imajdakinin yerine geçer:

```json
{ "Test": ["CMD", "node", "-e", "fetch('http://localhost:3000/api/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"], "Interval": 30000000000, "Timeout": 10000000000, "StartPeriod": 30000000000, "Retries": 3 }
```

- Yeni sürüm sağlıklı olmazsa trafik eskisinde kalır.

**5.8 Yedek**
- PostgreSQL yedeklemesi bu geçişte ertelendi. Eski SQLite `db:backup` zamanlaması (varsa) kapatılmalıdır. İleride Dokploy'un PostgreSQL S3 yedekleri etkinleştirilebilir.
- Volume içindeki `storage/` klasörü için Dokploy **Volume Backups** kullanılabilir.

**5.9 Yapay zekâ bağlantısı**
- Giriş yapın → Soru havuzu → **Yapay zekâ bağlantısı** → anahtar oluşturun.
- Sayfadaki adres `https://<alan adı>/api/mcp` olmalı.
- Ayrıntı: [MCP.md](MCP.md).

---

**5.10 Başka ortamdan içerik almak (kurum taşıma)**
- Kaynak ortamda `/admin` → kurumu seçin → **Kurum taşıma → Dışa aktar** → **Paketi indir** (katalog, müfredat, sorular, etkin yılın sınıfları ve dersleri, yıllık planlar, tatiller, puan cetvelleri; isteğe bağlı arşiv ve kaynak PDF'leri).
- Hedef ortamda kurumu açın (ya da seçin) → **İçe aktar** → paketi seçin → **Önizle** → (sınıf varsa eğitim yılını seçin) → **Uygula**. Sınıf derslerine öğretmenler hedefte atanır. Planların haftaları hedefteki tatillere göre dağıtılır: planlarla birlikte **Tatiller**'i de seçin (planlar seçilince kendiliğinden işaretlenir). Tatiller sonradan girilirse planı Takvim'den yeniden kaydedin.
- İki ortam aynı uygulama sürümünde olmalı (paket farklı şema sürümünü reddeder). Kaynak PDF'leriyle paket ~150 MB olabilir: 2.12'deki vekil sınırı 200 MB'tan küçük olmamalı.
- Öğrenci ve sonuç verisi pakete girmez; bunlar için veritabanı kopyası gerekir (bölüm 7).

## 6. Güncelleme

1. Değişiklikleri depoya gönderin (`git push`).
2. Dokploy → **Deploy**. İsterseniz otomatik dağıtım (webhook) açın.
3. Açılışta yeni migration'lar uygulanır. Ardından sunucu, ders kataloğuna bağlanmamış kayıtları bağlar (`src/instrumentation-node.ts`; günlükte `[başlangıç] Ders kataloğu …` satırları). Elle betik çalıştırmak gerekmez.

**Şema değişikliğinden önce** PostgreSQL veritabanının bir yedeğini (ör. `pg_dump -Fc`) almanız önerilir.

Migration'lar yalnızca ileri yönlü uygulanır. Sütun / tablo silen bir migration'ı yayına göndermeden önce yerelde, yayın verisinin bir kopyasıyla deneyin.

---

## 7. Geri dönüş

**Kod hatası**
- Dokploy → **Deployments** → önceki sürüm → **Rollback**.
- Yeni sürüm migration uyguladıysa eski kod yeni şemayla çalışmayabilir. Bu yüzden şema değişikliklerini geriye uyumlu yazın: önce sütun ekleyin, kullanımdan sonra silin.

**Veri kaybı / bozulma**
- PostgreSQL yedeğinden geri yükleme yapılır (`pg_restore` veya Dokploy veritabanı yedeği).
- SQLite → PostgreSQL geçişinden hemen sonraki ilk 1–2 haftada, eski `/app/data/app.db` dosyası acil geri dönüş ağı olarak volume içinde korunur.

---

## 8. Sorun giderme

| Belirti | Olası neden | Çözüm |
|---|---|---|
| Container açılır açılmaz kapanıyor, günlükte `AUTH_SECRET` | Değişken eksik / kısa | Bölüm 4 |
| Her dağıtımda dosyalar sıfırlanıyor | Volume bağlanmamış | 5.3 (`/app/data`) |
| Veritabanına bağlanılamıyor | `DATABASE_URL` yanlış ya da PostgreSQL servisi hazır değil | Bölüm 4 (`postgresql://...`) |
| Kesim görselleri dağıtımdan sonra kayboluyor | `STORAGE_DIR` volume dışında | `/app/data/storage` |
| HTTPS sertifikası alınamıyor | DNS henüz yayılmadı ya da 80 / 443 kapalı | A kaydını ve güvenlik duvarını kontrol edin; birkaç dakika bekleyin |
| `/api/mcp` 401 | Anahtar yanlış / iptal edilmiş | Yeni anahtar oluşturun ([MCP.md](MCP.md)) |
| MCP'deki onay bağlantıları `localhost`'a gidiyor | `MCP_APP_URL` eksik | Bölüm 4 |
| Saatler 3 saat kayık | Saat dilimi | `APP_TIME_ZONE=Europe/Istanbul`; uygulama sunucudan bağımsız olarak bu dilimi kullanır |
| Derleme sırasında sunucu donuyor | Bellek yetmiyor | Bölüm 9.2 |

---

## 9. Notlar

**9.1 Neden PostgreSQL?**
- Eşzamanlı okuma/yazma, standart SQL araçları (DbGate, `psql`), güvenilir kısıt ve indeks desteği.
- Dosyalar için ileride S3'e geçilebilir (`src/shared/storage.ts` tek giriş noktası).

**9.2 Derlemeyi sunucu dışında yapmak**
- Next derlemesi sunucuda yaklaşık 2 GB bellek ister.
- Küçük sunucuda imajı GitHub Actions'ta derleyip bir registry'ye (ör. GHCR) gönderin.
- Dokploy'da kaynağı **Docker image** yapın; Dokploy yalnızca çeker ([Going Production](https://docs.dokploy.com/docs/core/applications/going-production)).

**9.3 Öğrenci verisi**
- Uygulama öğrenci kişisel verisi (ad, numara, sonuç, yoklama) tutar.
- Sunucunun konumu, yedeklerin şifrelenmesi (S3 tarafında) ve erişimi kimlerin yöneteceği, kurumun KVKK yükümlülükleri açısından karara bağlanmalı.

---

## 10. Eski AÖL denemelerinin aktarımı

### AÖL kurumunun tam aktarımı

Kurumun 2026–2027 eğitim yılı mevcut olmalı. İki sınav, 1. kayıt dönemine 27 Kasım ve 12 Aralık 2026 tarihleriyle kaydedilir. Komut kurum kimliğini ve `--name` ile verilen adı doğrular; ad büyük/küçük harf ve Türkçe karakter farkı gözetmeden karşılaştırılır. Soru kayıtlarının kaynak notu kurumun kayıtlı adıyla başlar, bu yüzden tekrar çalıştırmada aynı adı verin.

#### Terminalden aktarım

Hazırlanmış özel veri klasörünü test konteynerinde `/app/data/aol-aktarim` dizinine kopyalayın. Klasör soru görsellerini, ders dağılımını ve iki sınavın doğrulanmış ham cevaplarını içerir.

```sh
node /app/scripts/import-aol-exam-archive.cjs --owner KURUM_ID --name "KURUM ADI" --input /app/data/aol-aktarim
```

Önizlemeyi doğruladıktan sonra komutu `--apply` ile çalıştırın. Aktarım mevcut öğrencileri ad soyadla eşleştirir, eksik kayıtları oluşturur ve atanmış kitapçık düzenini kaynakla karşılaştırır. Tekrar çalıştırma aynı soru ve sonuçları çoğaltmaz. Komutun JSON çıktısını yerel aktarım raporu olarak saklayabilirsiniz.

Kaynak paketi yeniden oluşturmak gerekirse `python scripts/prepare-aol-exam-archive.py AOL_TRANSFER_YOLU YENI_PAKET_DIZINI` çalıştırılır. Python ortamında eski kitapçık hazırlayıcının bağımlılıkları kurulu olmalıdır.

### Yalnızca sonuç aktarımı

İki eski sınav, test ortamındaki AÖL kurumuna ayrı kişisel denemeler olarak eklenebilir. Aktarımdan önce kurumun öğrencilerini, ders kataloğunu ve ilgili eğitim yılını oluşturun. Sınav tarihi için gerçek uygulama tarihini kullanın.

| Sınav | Kaynak | Eski okuyucunun veri dosyası | Sonuç dosyası |
|---|---|---|---|
| İlk sınav | `ilk` | `optik_okuyucu/data.js` | `aol_optik_sonuclar_2026-12-07.csv` |
| İkinci sınav (basılı adı Deneme 3) | `ikinci` | `optik_okuyucu/data_deneme3.js` | Doldurulmuş formlar okunduktan sonra indirilen `aol_deneme3_sonuclar_*.csv` |

Bu sürümü test ortamına dağıtın ve veri dosyalarıyla CSV'leri test konteynerindeki `/app/data/aol-import` dizinine yerleştirin. Aşağıdaki `KURUM_ID` ve `YYYY-MM-DD` alanlarını doldurun. Eğitim yılı ve kayıt dönemini kontrol edin.

```sh
node /app/scripts/import-aol-history.cjs \
  --owner KURUM_ID --source ilk --name "AÖL Birinci Deneme" \
  --year 2026 --term 1 --date YYYY-MM-DD \
  --master /app/data/aol-import/data.js \
  --csv /app/data/aol-import/aol_optik_sonuclar_2026-12-07.csv
```

İlk çalıştırma JSON önizlemesi verir. Katılımcı sayısını, eşleşen sonuçları ve bekleyenleri kontrol ettikten sonra aynı komutu sonuna `--apply` ekleyerek çalıştırın. Raporu dosyaya almak için `> /app/data/aol-import/birinci-rapor.json` ekleyebilirsiniz. İkinci sınav için kaynağı, adı, tarihi, veri dosyasını ve CSV'yi değiştirin.

Kurum kimliğini bilmiyorsanız konteyner içinde `node -e 'const db = new (require("@prisma/client").PrismaClient)(); db.institution.findMany({select:{id:true,name:true}}).then(console.table).finally(() => db.$disconnect())'` komutuyla kurumları listeleyebilirsiniz.

Komut dersleri katalog kodundan, öğrencileri benzersiz ad soyad eşleşmesinden bulur. Eşleşmeyen veya aynı adlı öğrenciler için form numarasını kurum öğrenci numarasına bağlayan bir JSON dosyası oluşturun. Örneğin `{"12":"8000000007"}`. Dosyayı `--student-map DOSYA` ile verin. Aynı CSV yeniden verildiğinde kayıt çoğalmaz. Sonraki CSV ile bekleyen sonuçlar tamamlanabilir.

Yerelde aynı seçenekleri `npx tsx scripts/import-aol-history.ts` ile kullanabilirsiniz. `DATABASE_URL` değerini hedef test veritabanına açıkça ayarlayın.

Aktarılan sınavlar **Denemeler** ekranında ve öğrencinin dönem denemesi geçmişinde görünür. JSON raporu, CSV'ye giren dersler için ortalama puanı ve soru bazında doğru, yanlış, boş ve çift işaret sayılarını verir. Çift işaretler yanlış sayısına da dahildir. Soru metni, görseli ve soru havuzu kullanım geçmişi için havuz kaydı gerekir.

## 11. SQLite → PostgreSQL Geçişi (tek canlı ortam)

Ön koşul: mevcut canlı ortamın son SQLite sürümünde (`v0.37.0`) olması ve tüm eski SQLite migration'larının uygulanmış olması gerekir.

1. Dokploy'da aynı proje içine PostgreSQL 16 servisini (`derstakip-db`) açın.
2. Kısa bakım penceresi (~5–15 dk):
   - Eski SQLite sürümünde son tutarlı yedeği alın: `docker exec <container> npm run db:backup` (çıktı: `/app/data/backups/app-YYYYMMDD.db`).
   - Uygulama konteynerini durdurun (aktarım sırasında yazma olmasın) ve varsa eski `db:backup` zamanlamasını kapatın.
   - Yeni PostgreSQL üzerinde şemayı kurun: `DATABASE_URL=postgresql://... npx prisma migrate deploy`.
   - Veriyi aktarın ve doğrulayın:
     `node scripts/migrate-sqlite-to-pg.mjs --source /app/data/backups/app-YYYYMMDD.db --target "postgresql://..."`
     Betik 60 tablonun satır sayılarını ve `ExamQuestionImage` toplam bayt boyutunu karşılaştırır; herhangi bir uyuşmazlıkta hata koduyla çıkar.
3. Dokploy'da `DATABASE_URL` değişkenini yeni PostgreSQL adresine (`?connection_limit=15&pool_timeout=20`) çevirin (`STORAGE_DIR=/app/data/storage` ve `derstakip-data` volume'u değişmez).
4. Yeni PostgreSQL sürümünü yayınlayın (`v0.38.0`).
5. `/api/health`, giriş, öğrenci araması, optik/deneme görseli, veli karnesi ve AÖL ekranlarını doğrulayın.
6. Volume içindeki eski `/app/data/app.db` dosyasına dokunmayın; ilk 1–2 hafta geri dönüş güvenlik ağı olarak saklayın.

*Not: Kurum taşıma (`.zip`) paketleri `_prisma_migrations` son migration adını kontrol ettiği için geçiş öncesi alınmış paketler yeni sürüme yüklenmez; geçiş sonrası yeniden dışa aktarılır.*

## 12. Hata takibi (Bugsink, isteğe bağlı)

Sunucu ve tarayıcıdaki beklenmeyen hatalar `@sentry/node` ve `@sentry/browser` ile Bugsink'e (tek konteyner, ~80–100 MB RAM) gönderilebilir. Kişisel veri (`dataCollection` alanları kapalı), çerez, istek gövdesi, sorgu parametreleri ve tekil bağlantı anahtarları (`/o/…`, `/veli/…`, `/cozum/…`, `/davet/…`, `/sifre/…`) gönderilmeden önce temizlenir. 4xx ve Next.js yönlendirme hataları raporlanmaz.

**Dokploy'da kurulum:**
1. *DersTakip* projesinde **Create Service → Application** (veya Docker Compose) → ad: `derstakip-bugsink`, imaj: `bugsink/bugsink:latest`, port: `8000`.
2. **Volume Mount:** `derstakip-bugsink-data` → `/data`.
3. **Environment:**
   - `SECRET_KEY`: `openssl rand -base64 48`
   - `CREATE_SUPERUSER`: `admin@example.com:<güçlü-şifre>`
   - `PORT`: `8000`
   - `DATABASE_PATH`: `/data/db.sqlite3`
   - `SINGLE_USER`: `True`
   - `BEHIND_HTTPS_PROXY`: `True`
4. Arayüzü HTTPS alan adıyla (ör. `hatalar.<kurum>.com`) açıp bir proje oluşturun ve verilen DSN'i kopyalayın.
5. `derstakip` uygulamasının **Environment** ayarlarına `SENTRY_DSN` olarak ekleyin (aynı Dokploy projesinde iç ağ adresi `http://<anahtar>@derstakip-bugsink:8000/1` kullanılabilir) ve **Reload** edin.

**Yerelde denemek için:** `docker compose up -d` sonrası `http://localhost:8000` adresine `admin@derstakip.local` / `admin1234` ile girip bir proje oluşturun ve DSN'i `.env` dosyasına `SENTRY_DSN=...` olarak ekleyin.

## 13. Tarihsel SQLite migration notları (v0.5.0 ve v0.29.0)

v0.5.0 (`check-institution-types.mjs`) ve v0.29.0 (`check-plain-link-tokens.mjs`) açılış denetimleri eski SQLite veritabanlarını korumak içindi. PostgreSQL geçişi güncel şemadan (`v0.37.0`) yapıldığı için bu betikler ve `0_init`–`20270105` arası SQLite migration'ları kaldırılmıştır.

---

Kaynaklar:
- [Dokploy: Build Type](https://docs.dokploy.com/docs/core/applications/build-type)
- [Dokploy: Domains](https://docs.dokploy.com/docs/core/domains)
- [Dokploy: Advanced (Volume Mount)](https://docs.dokploy.com/docs/core/applications/advanced)
- [Dokploy: Volume Backups](https://docs.dokploy.com/docs/core/volume-backups)
- [Dokploy: Going Production](https://docs.dokploy.com/docs/core/applications/going-production)
