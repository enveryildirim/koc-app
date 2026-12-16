# DersTakip tanıtım ve "nasıl yapılır" videoları

Yaklaşık 75 saniyelik, sessiz, ekran yazılı genel tanıtım videosu. Gerçek uygulamanın ekran görüntüleriyle,
[Remotion](https://www.remotion.dev) ile kurgulanır. Uygulama değiştikçe görüntüler yeniden alınıp video yeniden üretilir.

Ayrıca sayfa yardımındaki ("?" paneli) 20–35 saniyelik "nasıl yapılır" videoları da burada üretilir; bkz. [Nasıl yapılır videoları](#nasıl-yapılır-videoları).

Ana uygulamadan ayrı bir projedir: kendi `package.json` dosyası vardır. Kök `tsconfig.json`, ESLint ve Docker imajı bu klasörü kapsamaz.

## Akış

1. **Açılış**: logo ve tek cümle.
2. **Öğretmen (telefon)**: kişisel bağlantıyla giriş, bugünün dersleri, gelmeyene dokunma, kaydetme.
3. **Özet**: göstergeler, "yoklama alındı" sayısı, dikkat isteyenler.
4. **Ödevler**: "Tümünü yaptı" işaretleme, yapmayan ve eksik olanlar.
5. **Denemeler**: katılım, ortalama net, sıralı sonuç listesi.
6. **Haftalık takip**: dikkat isteyen öğrenci, plana göre geride kalan ders.
7. **Öğrenci kartı**: başarı skoru ve gerekçesi.
8. **Veli (telefon)**: veli karnesi.
9. **Kapanış**: kurulum rehberi ve "adlar örnek veridir" notu.

Senaryo `src/scenes.ts` dosyasındadır. Her sahnenin başlığı, açıklaması, süresi ve adımları buradadır.
Adımlar şunları belirler: hangi görüntü, kamera nereye yakınlaşır, imleç nereye tıklar, ne vurgulanır.

## Görüntüleri almak

`capture/capture.mjs` çalışan bir DersTakip sunucusunda şunları yapar:

1. Platform yöneticisi olarak bir örnek kurum ("Örnek Anadolu Lisesi") ve bir kurum yöneticisi hesabı açar.
2. Öğretmen telefonunda yoklama alır.
3. Ödev işaretler.
4. Ekranların görüntülerini `public/shots/` klasörüne yazar.
5. Videoda hedef alınacak öğelerin kutularını `public/shots/shots.json` dosyasına yazar.

> **Yalnızca test veritabanıyla çalıştırın.** Betik veriyi değiştirir. Her çalıştırmada yeni bir örnek kurum açılır.
> Kurum yöneticisi birden çok kuruma üye olursa menüde kurum seçici görünür. Temiz görüntü için her seferinde taze bir test veritabanı kullanın.

```console
# Ana uygulama klasöründe, ayrı bir test veritabanıyla ve ayrı derleme klasörüyle:
DATABASE_URL=file:/tmp/video.db npx prisma migrate deploy
DATABASE_URL=file:/tmp/video.db NEXT_DIST_DIR=.next-test npx next dev -p 3120

# video/ klasöründe:
npm i
npx playwright-core install chromium   # ya da CHROME=<chromium yolu>
BASE_URL=http://localhost:3120 VIDEO_DATABASE_URL=file:/tmp/video.db ADMIN_EMAIL=<platform yöneticisi> ADMIN_PASSWORD=<şifre> npm run capture
```

Görüntüler depoya eklenmez (`.gitignore`). Video her zaman güncel ekranlardan üretilir.

Örnek kurum verisi bugünün tarihine göre üretilir: bugünün ilk iki ders saatinin yoklaması alınmış, son ikisi bekler.
Bu yüzden çekimi tatil olmayan bir hafta içi günde yapın; hafta sonu öğretmen ekranında ders olmaz ve betik durur.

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
