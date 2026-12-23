# Ders Takip yapay zekâ bağlantısı (MCP)

Öğretmenin kullandığı yapay zekâ agent'ı (Claude Code, Claude Desktop, Cursor ve MCP destekleyen diğerleri) soru havuzuna bağlanır. Agent soruları:

- yazar,
- kaynaktan aktarır (PDF, fotoğraf, Word),
- kesilmiş soruları yazıya geçirir.

Soruyu agent'ın kendi modeli üretir; uygulamada model çağrısı ya da API ücreti yok. Agent'ın eklediği her soru, öğretmen onaylayana kadar havuzda ve sınav kurarken görünmez.

Bu belge iki okuyucu için: bağlantıyı kuran öğretmen / yönetici (1–5) ve geliştirici (6).

**Bir bağlantı tek birime bağlıdır.** Kurum (ör. Örnek Kurum) birden fazla birimden oluşabilir: Örnek Kurum Lise, Örnek Kurum AÖL, Örnek Kurum Dahili. Agent'ın eklediği sorular yalnızca bağlantının birimine gider; başka birimin havuzunu göremez. Birden fazla birimle çalışacaksanız her birim için ayrı bağlantı kurun.

## 1. Bağlanma

### Uzaktan (önerilen)

1. Kurum panelinde bağlanacak birime geçin, sol menüden **Yapay zekâ bağlantısı** sayfasını açın (`/kurum/yapay-zeka`). Sayfa başlığında birim yazar.
2. **Promptu kopyala** ile kurulum metnini yapay zekâ aracınıza gönderin. Elle kurmak için aynı sayfada Claude, Claude Code, Codex, ChatGPT, Google Antigravity ve Gemini adımlarını açın.
3. Ders Takip izin ekranı açıldığında kurum yöneticisi hesabınızla giriş yapın, **birimi seçin** ve bağlantıyı onaylayın. Ekranda yöneticisi olduğunuz birimler kurumlarına göre listelenir; açık olan birim seçili gelir.
4. Bağlantıyı kapatmak için o birimin sayfasındaki **Bağlantıları yönet** bölümünü kullanın.

Sunucu adresi `https://<uygulama adresi>/api/mcp`, taşıma yöntemi Streamable HTTP. İstemcideki ad ve kimlik birim adını taşır: **Ders Takip · Örnek Kurum Dahili**, `ders-takip-ornek-kurum-dahili`. Böylece iki birimin bağlantısı istemcide yan yana durur, biri ötekinin üzerine yazılmaz. OAuth 2.1 akışı otomatik istemci kaydı (DCR) ve PKCE S256 kullanır. Buluttan bağlanan araçlar için herkese açık HTTPS adresi gerekir. Üretimde MCP, `MCP_APP_URL` veya `APP_URL` ile geçerli bir dış HTTPS adresi tanımlandığında çalışır.

API anahtarıyla bağlantı 2026-12-16'da kaldırıldı; uzaktan bağlantı yalnızca OAuth ile kurulur. Eski anahtarlar artık çalışmaz.

Uzaktan bağlantıda agent görselleri base64 olarak gönderir. HTTP isteği en fazla 8 MiB olabilir. Birden fazla büyük görseli ayrı çağrılara bölün.

### Yerel (veritabanının olduğu bilgisayarda)

Anahtar gerekmez. Proje klasöründeki `.mcp.json` Claude Code'a sunucuyu tanıtır (`npm run mcp`). Başka bir araçta proje yolunu verin:

```json
{
  "mcpServers": {
    "ders-takip": { "command": "npm", "args": ["--prefix", "/proje/yolu", "run", "--silent", "mcp"] }
  }
}
```

Veritabanında birden fazla birim varsa `MCP_OWNER_INSTITUTION_ID=<birim kimliği>` (ve gerekirse `MCP_OWNER_EMAIL=<yönetici e-postası>`) ortam değişkenini verin. İnceleme bağlantıları varsayılan olarak `http://localhost:3000`'e gider; değiştirmek için `MCP_APP_URL`.

Yerelde görsel, dosya yolu (`image.path`) ya da base64 olarak gönderilebilir.

## 2. Ne istenebilir

Agent'a doğal dille yazmanız yeterli. Örnekler:

- "10. sınıf matematik, *Trigonometrik oranlar* konusundan 5 çoktan seçmeli soru yaz."
- "Şu PDF'teki soruları havuza aktar: ~/Belgeler/deneme-3.pdf" (cevap anahtarıyla, şekiller kesilerek)
- "Bu soruların benzerini, sayıları değiştirerek 3'er tane üret."
- "Havuzdaki metinsiz (kesilmiş) soruları yazıya geçir."
- "Seviye-3 İlmihal'de cevabı girilmemiş soruları çöz." / "Konusu boş soruları müfredat konularına bağla."

Agent eksik bilgiyi tek mesajda sorar: ders, sınıf düzeyi; yeni yazmada konu, sayı ve tür. Seçenekleri havuzdan alır.

**Hazır tarifler.** Claude Code'da `/mcp__ders-takip__<ad>` ile çağrılır:

| Tarif | Ne yapar |
|---|---|
| `write_questions` | Yeni soru yazar: konu, sayı, tür, zorluk ve isteğe bağlı esinlenilecek kaynak |
| `import_questions` | Bir dosyadaki soruları olduğu gibi aktarır: cevap anahtarı, şekiller |
| `transcribe_questions` | Kesilmiş (yalnızca görsel) soruların metnini yazar |
| `maintain_questions` | Havuzdaki soruların eksiğini doldurur: cevap, çözüm, konu, bilişsel düzey (bkz. 4a) |

## 3. Onay

Agent'ın eklediği sorular **Soru havuzu → Durum: Onay bekleyen** listesine düşer (`/kurum/soru-havuzu?status=review`). Agent'ın verdiği inceleme bağlantısı birimi de taşır (`&unit=…`); tarayıcıda başka birim açıksa sayfa "… birimine geç" uyarısı gösterir. Liste gruplara ayrılmıştır:

| Grup | Anlamı | Ne yapılır |
|---|---|---|
| Havuzda aynısı var | Metni havuzdaki bir soruyla neredeyse aynı | "Karşılaştırın" ile iki soruyu yan yana açın; tekrarsa silin |
| Agent notu var | Agent bir noktadan emin değil (okunamayan yer, şüpheli anahtar, varsayım) | Notu okuyun, soruyu düzeltin |
| Anahtarsız, agent çözdü | Kaynakta cevap anahtarı yoktu ya da cevap sonradan agent'a çözdürüldü | Cevabı kontrol edin |
| Cevabı eksik | Cevap girilmemiş | Karttan cevabı işaretleyin |
| Sorunsuz görünen | Yukarıdakilerin hiçbiri | "Listedeki n sorunun tümünü onayla" |

Kartta sorunun nasıl yapıldığı yazar: **YZ · Aktarıldı / Uyarlandı / Yeni yazıldı**. Kaynak ve sayfa, kaynak notunda görünür.

Onaylanmamış soru sınava eklenemez.

## 4. Kesilmiş soruların metni

PDF ya da fotoğraftan kesilen soru görsel olarak saklanır ve kitapçıkta görsel olarak basılır. Metni yoksa aramada çıkmaz ve benzer soru bulmada kullanılamaz. Kartta bu durum **Metinsiz** olarak görünür.

**Agent ile:** "Havuzdaki metinsiz soruları yazıya geçir" ya da `transcribe_questions` tarifi.

- Agent görseli okur, kökü ve şıkları olduğu gibi yazar.
- Formülleri düz metinle yazar (√2, x², π).
- Okuyamadığı soruya metin yazmaz; "Bakım notu" bırakır ve size söyler.
- Metin soruyu yeniden onaya düşürmez. Kartta **Metin · YZ** yazar, ayrıntı panelinde "yapay zekâ ile çıkarıldı · kontrol edin" uyarısı görünür.
- Öğretmenin elle yazdığı metnin üzerine yazmaz.

**Elle:** kartta **Metinsiz** rozetine tıklayın. Ayrıntı panelindeki "Soru metni" alanına yazın.

Metin yazılmasa da aynı görselin ikinci kez kesilmesi yakalanır: kesme ekranında "havuzda zaten var" uyarısı çıkar.

## 4a. Havuzdaki soruların bakımı

Agent havuzdaki soruların eksiğini doldurabilir: cevap, çözüm, konu (müfredata bağlanır), bilişsel düzey, kesilmiş sorunun metni. Örnek: "Kâfiye Seviye-5'te cevabı olmayan soruları çöz", ya da `maintain_questions` tarifi.

- Agent yalnızca **boş** alanı doldurur. Dolu bir alanı (öğretmenin ya da kaynağın yazdığını) değiştirmez; yanlış bulursa notuna yazar.
- Cevap, çözüm, konu ya da bilişsel düzey dolduran soru **yeniden onaya düşer**; agent'ın verdiği cevap "Anahtarsız, agent çözdü" grubunda görünür. Onaylanana kadar soru havuzda ve sınavda görünmez. Soru daha önce bir sınava girdiyse sınavda kalır; agent'ın yazdığı cevap ve çözüm onaya kadar kitapçıkta ve çözüm sayfasında gösterilmez (`QuestionItem.agentFilled`).
- Emin olmadığı soruyu boş bırakır ve **Bakım notu: …** diye not düşer. Not alan soru bir sonraki turda agent'ın önüne gelmez.
- Kesilmiş sorunun yalnızca metni yazıldıysa soru onaya düşmez (bkz. 4).

## 5. Güvenlik

- **Kapsam:** Bağlantı tek birime bağlıdır; başka birime erişemez. İzin ekranında yönetici şunları seçer:
  - **Ne yapabilsin:** yalnızca okuma ya da okuma + onaya soru gönderme ve eksik alan doldurma. Salt okuma bağlantısına yazma araçları (`add_questions`, `update_questions`) ve yazma tarifleri hiç verilmez.
  - **Dersler ve düzeyler:** hiçbiri seçilmezse hepsi. Sınır dışındaki sorular, dersler, düzeyler ve müfredat satırları bağlantıya görünmez (liste, arama, benzer soru); sınır dışına soru kaydedilemez, yeni ders ya da düzey açılamaz (`confirmedNew`).
  - Kapsam izin kaydında durur (`McpOAuthGrant.access`, `subjectIds`, `levelIds`) ve her araç çağrısında uygulanır.
- **Kim yaptı:** Bağlantı onaylayan hesaba bağlıdır. Eklenen ya da doldurulan her soruya "onaylayan · istemci" etiketi yazılır (`QuestionItem.aiBy`); soru kartında görünür ve bağlantı kaldırılsa da kalır. Bağlantı listesinde onaylayan, yetki ve kapsam görünür.
- **Öğretmen bağlantısı:** Öğretmenler hesapsız (giriş bağlantısıyla) girdiği için bağlantıyı bugün yalnız birim yöneticisi onaylar; öğretmene özel bağlantı için yönetici, kapsamı o öğretmenin dersleriyle sınırlayabilir.
- **OAuth:** Birimin yöneticisi bağlantıya izin verir veya panelden kaldırır. İzni veren hesap "Tüm cihazlardan çık" dediğinde ya da şifresi davet bağlantısıyla yeniden belirlendiğinde o hesabın onayladığı bütün bağlantılar da kapanır (çalınan bir oturumla verilmiş izin kalmasın); agent'ın yeniden bağlanması gerekir. İzin verilirken seçilen birimin yöneticisi olunduğu sunucuda yeniden denetlenir. Erişim belirteci bir saat, bağlantı 90 gün geçerlidir. Yenileme belirteci her kullanımda değişir. Eski bir yenileme belirteci ya da kullanılmış bir izin kodu yeniden sunulursa izin kapanır. Aynı istemci aynı birime yeniden bağlanınca eski bağlantısı yenisiyle değişir; bir hesabın bir birimde en çok 20 bağlantısı olur, aşılınca en uzun süredir kullanılmayan kapanır. Yöneticilikten çıkarılan hesabın o birimdeki bağlantıları silinir.
- **Saklama:** Uygulama belirteçlerin kendisini saklamaz, yalnızca özetini tutar.
- **Paylaşılan veri:** Agent'a yalnızca soru havuzu ve müfredat bilgisi gider. Öğrenci ve sonuç verisi MCP'den paylaşılmaz.
- **Sizin sorumluluğunuzda olanlar:**
  - Uzaktan bağlantı yalnızca HTTPS ile yayına alınmalı.
  - Agent'ın kullandığı model sağlayıcısına (Anthropic, OpenAI…) gönderilen içerik o sağlayıcının koşullarına tabidir. Kitap sayfası aktarırken telif sorumluluğu kurumdadır; agent talimatı bu yüzden her soruda kaynak ve sayfa (kaynak notu) ister.

## 6. Geliştirici notları

| Dosya | İçerik |
|---|---|
| `src/mcp/bank-server.ts` | Araçlar ve tarifler (`createBankServer`); iki giriş noktası da bunu kullanır |
| `src/mcp/server.ts` | Yerel giriş (stdio, `npm run mcp`); birim `MCP_OWNER_INSTITUTION_ID` / `MCP_OWNER_EMAIL` ya da tek birim |
| `src/app/api/mcp/route.ts` | Uzak giriş (Streamable HTTP, durumsuz, JSON yanıt); birim OAuth izninden |
| `src/app/mcp/yetki/page.tsx` | İzin ekranı: birim seçimi (yöneticisi olunan birimler), yetki (okuma / yazma), ders ve düzey sınırı, onay |
| `src/modules/identity/internal/mcp-oauth.ts` | İstemci kaydı, OAuth izinleri ve belirteçlerin doğrulanması |
| `src/shared/mcp.ts` | Ad sabitleri; `mcpConnection`: birime özel istemci adı ve kimliği |
| `src/mcp/guide.ts` | Agent talimatları (İngilizce): sunucu talimatı ve tarif metinleri |
| `src/mcp/rules/institution.md` | Kuruma özel kurallar; her çağrıda okunur, sunucu yeniden başlatılmadan değişir |

**Araçlar**

| Araç | İş |
|---|---|
| `get_bank_context` | Bağlantının birimi (`unit`: ad, kurum, tür), dersler, düzeyler, soru türü kuralları, müfredat konu / kazanımları, kurum kuralları |
| `search_questions` | Kelime araması ya da `similarTo` ile taslağın havuzdaki aynı / benzer soruları |
| `add_questions` | Soruları kaydeder: hepsi ya da hiçbiri. Onay bekler. Yanıtta `similar` (tekrar adayları) |
| `list_questions` | Bakım listesi: eksiğe göre (`no_answer`, `no_explanation`, `no_topic`, `no_outcome`, `no_level`, `untranscribed`, `agent_note`) ders / düzey / konu süzgeçli, en fazla 20; kesilmiş sorular görselleriyle. Bakım notu olanlar atlanır (`includeNoted`) |
| `update_questions` | Yalnızca boş alanları doldurur (cevap, çözüm, konu, bilişsel düzey, kesilmiş sorunun metni); dolu alan `kept` döner. Metin dışı doldurma soruyu onaya düşürür, cevap `answerBy = agent`. Not `Bakım notu:` önekiyle eklenir. Hepsi ya da hiçbiri |

**Kayıttaki alanlar** (QuestionItem):

| Alan | Değer |
|---|---|
| `origin` | `AI` |
| `needsReview` | `true` |
| `basis` | `transcribed` / `adapted` / `original` |
| `answerBy` | `key` (kaynağın anahtarı) / `agent` (agent çözdü) |
| `agentNote` | Agent'ın şüpheleri |
| `transcript` + `transcriptBy` | Kesilmiş sorunun metni ve kimin yazdığı |
| `imageHash` | Kesilmiş görselin parmak izi |

Benzerlik hesabı: `src/modules/question-bank/similarity.ts`, görsel parmak izi: `internal/image-hash.ts`.

**Tuzak.** Modüllerdeki `import "server-only"` Next dışında hata verir. Yerel sunucu `tsconfig.mcp.json` ile bunu boş dosyaya yönlendirir.

**Deneme.** `@modelcontextprotocol/sdk` istemcisiyle:

- yerel için `StdioClientTransport` (`npm run mcp`, `DATABASE_URL` ile test veritabanı),
- uzak için `StreamableHTTPClientTransport` (`Authorization` başlığıyla).
