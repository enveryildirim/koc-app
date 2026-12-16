# DersTakip tanıtım ve "nasıl yapılır" videoları

Yaklaşık 75 saniyelik, sessiz, ekran yazılı genel tanıtım videosu. Gerçek uygulamanın ekran görüntüleriyle,
[Remotion](https://www.remotion.dev) ile kurgulanır. Uygulama değiştikçe görüntüler yeniden alınıp video yeniden üretilir.

Ayrıca sayfa yardımındaki ("?" paneli) 20–35 saniyelik "nasıl yapılır" videoları da burada üretilir; bkz. [Nasıl yapılır videoları](#nasıl-yapılır-videoları).

Ana uygulamadan ayrı bir projedir: kendi `package.json` dosyası vardır. Kök `tsconfig.json`, ESLint ve Docker imajı bu klasörü kapsamaz.

## Akış

Açılış sayfasının hikâyesini izler (yaklaşık 87 sn):

1. **Açılış**: logo, "Kurumunuzun takibi tek ekranda".
2. **Özet**: göstergeler, dikkat isteyenler, önümüzdeki 7 gün.
3. **Takibat**: haftalık takipte dikkat isteyen öğrenci ve girişi eksik dersler.
4. **Veri girişi (telefon)**: ödevde tümü "Yaptı", bir öğrenci "Yapmadı".
5. **Soru hazırlama**: soru havuzu (kazanım, yapay zekâ bağlantısı), havuzdan hazırlanmış sınavın kitapçığı.
6. **Optik okutma**: katılım, ortalama net, sıralı sonuç listesi.
7. **Deneme analizi**: cevap benzerliği (ilk çift açılır), konu analizi.
8. **Birim türleri**: Ortaokul (gelmeyenin velisine bildirim), Örgün lise (okul devamsızlığı sınırı), Açık lise (hazırlık).
9. **Rapor**: öğrenci kartında başarı skoru ve gerekçesi, veli karnesini WhatsApp ile gönderme.
10. **Veli (telefon)**: veli karnesi.
11. **Kapanış**: üç "gerekmez" ve "adlar örnek veridir" notu.

Senaryo `src/scenes.ts` dosyasındadır. Her sahnenin başlığı, açıklaması, süresi ve adımları buradadır.
Adımlar şunları belirler: hangi görüntü, kamera nereye yakınlaşır, imleç nereye tıklar, ne vurgulanır.

## Görüntüleri almak

`capture/capture.mjs` demo seed'inin kurduğu **Örnek Kurum**un birimlerinde demo hesabıyla gezer ve ekranların
görüntülerini `public/shots/`, hedef kutularını `public/shots/shots.json` dosyasına yazar. Veli bağlantısı oluşturduğu
ve bir ödevi işaretlediği için **yalnızca taze bir test veritabanıyla** çalıştırın (ödev sahnesi "Bekliyor" durumundan başlar).

```console
# Ana uygulama klasöründe: demo seed'i çalıştırılmış veritabanının kopyası ve ayrı derleme klasörü
sqlite3 prisma/dev.db ".backup /tmp/video.db"        # ya da taze bir veritabanında: DATABASE_URL=file:/tmp/video.db npx prisma migrate deploy && npx prisma db seed
DATABASE_URL=file:/tmp/video.db NEXT_DIST_DIR=.next-video npx next dev -p 3121

# video/ klasöründe:
npm i
npx playwright-core install chromium   # ya da CHROME=<chromium yolu>
BASE_URL=http://localhost:3121 VIDEO_DATABASE_URL=file:/tmp/video.db npm run capture
```

Demo hesabı varsayılan olarak seed'deki `demo@derstakip.com` hesabıdır (`DEMO_EMAIL`, `DEMO_PASSWORD` ile değiştirilebilir).
Görüntüler depoya eklenmez (`.gitignore`). Örnek veri seed'in çalıştığı güne göre kurulur; çekimi hafta içi bir günde yapın
(hafta sonu bugünün dersleri ve gelmeyenler boş görünür). Örnek verilerde kız ismi kullanılmaz.

## Önizleme ve video

```console
npm run dev       # Remotion Studio: sahneleri kare kare izleyin, zamanlamayı ayarlayın
npm run render    # out/derstakip-tanitim.mp4 (1920×1080, 30 fps)
npm run still     # out/kapak.png (kapak görseli)
```

Metin, süre ya da kamera değişikliği için yalnızca `src/scenes.ts` dosyasını düzenlemek yeterlidir.
Ekranın yerleşimi değişip bir hedef bulunamazsa `capture.mjs` hata verir ve hangi hedefin bulunamadığını yazar.

## Nasıl yapılır videoları

Tek bir işi adım adım gösteren kısa, sessiz videolar (yoklama almak, ödev vermek, deneme sonucu yüklemek …).
Solda iş adı ve numaralı adımlar (etkin adım vurgulu), sağda ekran; kapanışta "?" düğmesi hatırlatılır.

- Senaryolar: `src/howto/specs.ts` (kompozisyonlar Studio'da `NasilYapilir` klasöründe).
- Çekim: `capture/howto.mjs`. Görüntüler `public/howto/` klasörüne (depoya eklenmez).
- Çıktı: ana uygulamanın `public/videolar/<id>.mp4` ve kapak `<id>.jpg` dosyaları (1280×720). Uygulamada `src/shared/help/videos.ts`
  bu videoları listeler ve sayfa yardımlarına bağlar; birim testi dosyaların varlığını ve yazılan sürenin doğruluğunu denetler.

```console
# Taze test veritabanı ve sunucu (yukarıdaki gibi), sonra video/ klasöründe:
BASE_URL=http://localhost:3120 VIDEO_DATABASE_URL=file:/tmp/video.db ADMIN_EMAIL=<platform yöneticisi> ADMIN_PASSWORD=<şifre> npm run capture:howto
npm run render:howto                       # hepsi
npm run render:howto -- yoklama-almak      # yalnızca biri
```

Tek bir videoyu yeniden çekmek için kimliklerini verin: `npm run capture:howto -- odev-vermek`. Var olan görüntüler korunur,
yalnızca o videonunkiler değişir. Süre değişirse `src/shared/help/videos.ts` içindeki saniyeyi de güncelleyin (test uyarır).

Tür birimlerine özgü videolar (Dahili ders: ezber, devre karnesi, seviye geçişi; Açık lise: dönem denemesi, resmî sonuçlar,
dönem dersleri; Ortaokul: gelmeyenleri bildirmek, performans görevi, okul notu aktarımı; Örgün lise: okul notu, okul
devamsızlığı) ayrı bir kurumda çekilir: betik her tür için yeni bir birim ve o birimin kendi yöneticisini açar
(menüde birim seçici görünmesin), veriyi `prisma/seed-video-tur.ts` yazar. Hangi videonun hangi birimde çekildiği
`capture/howto.mjs` içindeki `UNITS` listesindedir; yalnızca bu videolar istenirse genel örnek kurum kurulmaz.
Yalnızca bir türde geçerli işin videosu yardım konusuna değil, o türün yardım paragrafına bağlanır (`TYPE_HELP_VIDEOS`).

Çekim de hafta içi bir günde yapılmalı. PDF'den soru videosu, uygulamanın soruları kendiliğinden bulmasına dayanır:
6 soru bulunamazsa betik durur.

## Lisans

Remotion, en fazla 3 kişilik ekipler için ücretsizdir. Daha büyük şirketler için ücretli lisans gerekir:
https://www.remotion.dev/docs/license
