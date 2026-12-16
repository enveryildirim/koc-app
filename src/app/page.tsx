import Link from "next/link";
import BankBand from "./_landing/BankBand";
import EntryDemo from "./_landing/EntryDemo";
import ExamAnalysis from "./_landing/ExamAnalysis";
import ProductHero from "./_landing/ProductHero";
import UnitWeek from "./_landing/UnitWeek";

/**
 * Açılış sayfası. Hero uygulamanın kendisini gösterir: Özet, takibat, soru hazırlama, optik okutma, rapor.
 * Hikâye: veri kolay girer → sistem sizin yerinize fark eder → sınav havuzdan hazırlanır → deneme hemen analiz edilir
 * → her birim kendi ihtiyacını bulur.
 * Görsel dil optik form; kendiliğinden oynayan tek sahne hero'daki uygulama penceresi,
 * diğer hareketler kullanıcı bir şey seçince oynar.
 */

/** Sistemin kendiliğinden fark ettikleri: Özet'teki "Dikkat isteyenler" listesinden örnekler. */
const SIGNALS: [string, string, string][] = [
  ["Notu düşen", "Emre T.", "Matematik: 2. yazılı 64 (1. yazılı 93)"],
  ["Devamsızlık sınırı", "Can Ö.", "Özürsüz 9 gün; sınır 10"],
  ["Ödev yapmayan", "Mert Y.", "Son 4 fen ödevinin 3'ünü yapmadı"],
  ["Kalma riski", "Murat A.", "3 zayıf ders; sınıf tekrarı riski"],
  ["Planın gerisinde", "10-A Fizik", "Yıllık planın 2 hafta gerisinde"],
  ["Yoklama alınmadı", "Salı 3. ders", "9-B Kimya, öğretmen adıyla listede"],
];

const NO_NEED: [string, string][] = [
  ["Veli uygulama indirmez", "Rapor ve bildirim WhatsApp'tan gider, karne telefonda tek bağlantıyla açılır."],
  ["Öğretmen şifre ezberlemez", "Kişisel giriş bağlantısıyla telefondan girer; kurulum yoktur."],
  ["Ayrı optik programı gerekmez", "Optik form sistemden basılır, cevap kâğıdı telefonla ya da okuyucuyla okunur."],
];

function Section({ id, title, lead, tone, children }: { id: string; title: string; lead: string; tone?: "paper"; children: React.ReactNode }) {
  return (
    <section aria-labelledby={id} className={`border-t border-rule ${tone === "paper" ? "bg-paper" : ""}`}>
      <div className="mx-auto max-w-6xl px-4 py-16 md:py-20">
        <h2 id={id} className="text-[2rem] leading-tight font-semibold sm:text-[2.4rem]">{title}</h2>
        <p className="mt-3 mb-10 max-w-[60ch] text-[16px] text-lead">{lead}</p>
        {children}
      </div>
    </section>
  );
}

export default function Home() {
  return (
    <div>
      <section className="mx-auto max-w-6xl px-4 pt-14 pb-16 md:pt-20 md:pb-24">
        <h1 className="max-w-[16ch] text-[2.9rem] leading-[1.02] font-semibold tracking-[-0.01em] sm:text-[4.2rem] lg:text-[4.8rem]">Kurumunuzun takibi tek ekranda.</h1>
        <div className="mt-6">
          <p className="max-w-[62ch] text-lg text-lead">
            Özet her sabah dikkat isteyen öğrenciyi gösterir. Sınav soru havuzundan hazırlanır, optik formlar telefonla okunur, sonuç veliye rapor olarak gider.
          </p>
          <Link href="/giris" className="btn-primary mt-7 px-5 py-2.5 text-base">Giriş yap</Link>
        </div>
        <div className="mt-12">
          <ProductHero />
        </div>
      </section>

      <Section id="veri-girisi" title="Kolay veri girişi işinizi kolaylaştırır" lead="Kayıt nerede doğuyorsa orada girilir: sınıfta öğretmenin telefonundan, okuldan gelen listeyle Excel'den." tone="paper">
        <EntryDemo />
      </Section>

      <Section id="fark-eder" title="Siz fark etmeden önce" lead="Proaktif takip: sorunu siz aramazsınız, DersTakip size getirir. Kayıtlara her gün bakar; notu düşen, devamsızlık sınırına yaklaşan, ödev yapmayan öğrenciyi nedeniyle birlikte Özet'e koyar. Bir tıkla öğrenci kartına, oradan veliye geçersiniz.">
        <ul className="divide-y divide-rule border-y border-rule">
          {SIGNALS.map(([kind, who, why]) => (
            <li key={kind} className="grid gap-1 py-4 sm:grid-cols-[13rem_10rem_1fr] sm:items-baseline sm:gap-6">
              <span className="font-display text-xl font-semibold [font-stretch:82%]">{kind}</span>
              <span className="text-[15px] font-medium text-ink">{who}</span>
              <span className="text-[15px]">{why}</span>
            </li>
          ))}
        </ul>
        <p className="mt-6 max-w-[62ch] text-[15px] text-lead">
          Deneme, ödev, devam ve not tek bir başarı skorunda birleşir; düşüş başladığında skor yanındaki nedenle birlikte görünür.
        </p>
      </Section>

      <Section id="soru-havuzu" title="Soru havuzu" lead="Sorular müfredattaki kazanımlara bağlı durur. MCP desteğiyle Claude, ChatGPT ya da Gemini gibi yapay zekâ aracınız kitaptaki ve PDF'teki soruları dakikalar içinde havuza aktarır. Öğretmen onaylayınca soruyu sınavda kullanırsınız." tone="paper">
        <BankBand />
      </Section>

      <Section id="deneme-analizi" title="Deneme biter, analiz hazır" lead="Formlar okunduğu anda sıralı liste, konu ve soru analizi çıkar. Aynı yanlış cevapları paylaşan öğrenci çiftleri ayrı listede görünür; kopya şüphesini dakikalar içinde incelersiniz.">
        <ExamAnalysis />
      </Section>

      <Section id="birimler" title="Her birime özgü özellikler, ihtiyaca tam çözüm" lead="Ortaokul, örgün lise ve açık lise birimleri tek kurum hesabında durur. Her birimin menüsü, Özet'i ve raporları kendi türüne göre şekillenir; öğrenciler ve raporlar birbirine karışmaz." tone="paper">
        <UnitWeek />
      </Section>

      <section aria-labelledby="video" className="border-t border-rule">
        <div className="mx-auto grid max-w-6xl items-center gap-10 px-4 py-16 md:grid-cols-[minmax(0,20rem)_1fr] md:py-20">
          <div>
            <h2 id="video" className="text-[2rem] leading-tight font-semibold">Videoda DersTakip</h2>
            <p className="mt-3 max-w-[40ch] text-[15px] text-lead">Özetten veli karnesine, birim türleriyle birlikte. Video 78 saniye ve sessizdir.</p>
          </div>
          <video className="w-full rounded-xl ring-1 ring-rule" src="/videolar/derstakip-tanitim.mp4" poster="/videolar/derstakip-tanitim.jpg" controls preload="none" muted playsInline />
        </div>
      </section>

      <section aria-labelledby="gerekmez" className="border-t border-rule bg-graphite text-surface">
        <div className="mx-auto max-w-6xl px-4 py-16 md:py-20">
          <h2 id="gerekmez" className="sr-only">Gerekmeyenler</h2>
          <ul className="grid gap-10 md:grid-cols-3 md:gap-12">
            {NO_NEED.map(([title, text]) => (
              <li key={title}>
                <p className="font-display text-[1.9rem] leading-[1.05] font-semibold [font-stretch:82%]">{title}</p>
                <p className="mt-3 max-w-[38ch] text-[15px] text-surface/70">{text}</p>
              </li>
            ))}
          </ul>
          <div className="mt-14 flex flex-wrap items-center justify-between gap-6 border-t border-surface/15 pt-10">
            <p className="max-w-[40ch] font-display text-[1.6rem] leading-tight font-semibold [font-stretch:82%]">Kurumunuz DersTakip&apos;te açıldıysa giriş yapın.</p>
            <Link href="/giris" className="btn px-5 py-2.5 text-base bg-surface text-graphite hover:bg-surface/85">Giriş yap</Link>
          </div>
        </div>
      </section>

    </div>
  );
}
