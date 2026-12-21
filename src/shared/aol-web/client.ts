import "server-only";
import { voteCode } from "./captcha-features";
import { readCaptchaImage } from "./captcha";
import {
  AolLayoutError, alertMessages, decodeCp1254, encodeFormCp1254, hiddenFields, parseCredits, parseExamEntry, parseTermCourses, parseTranscript,
  type AolCourse, type AolExamSession, type AolTranscriptRow,
} from "./parse";

/**
 * AÖL öğrenci sistemi istemcisi: öğrencinin bilgileriyle giriş, Dönem Dersleri sayfası, çıkış.
 * Akış `aol-transfer/aktarim.py` ile aynıdır (notes/aol-sistem-aktarimi.md). Şifre hiçbir yere yazılmaz.
 *
 * `AOL_WEB_BASE_URL` yalnızca yerel denemede sahte sunucuya yönlendirmek içindir; varsayılan gerçek site.
 */
const BASE_URL = (process.env.AOL_WEB_BASE_URL || "https://aolweb.meb.gov.tr/").replace(/\/?$/, "/");
const LOGIN_PAGE = "ogrenci_giris.aspx";
const CAPTCHA_PAGE = "randomImage.aspx";
const TERM_COURSES_PAGE = "AOL01029.aspx";
/** Ders Bilgileri (Alınan): başarılı ve başarısız ders sayfaları bu sayfanın çerçevesinde açılır (Referer bu sayfa olmalı). */
const TAKEN_COURSES_PAGE = "AOL01025.aspx";
const PASSED_PAGE = "AOL01003.aspx";
const FAILED_PAGE = "AOL01004.aspx";
const CREDITS_PAGE = "AOL01002.aspx";
const EXAM_ENTRY_PAGE = "AOL01012.aspx";
const USER_AGENT = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/156.0.0.0 Safari/537.36";
const TIMEOUT_MS = 30_000;
/** Bir oturumda okunan güvenlik kodu resmi: kod aynı kalır, rakam başına oylanır. */
const CAPTCHA_IMAGES = 5;
/** Yalnızca güvenlik kodu hatasında yeni oturumla tekrar denenir. */
const LOGIN_ATTEMPTS = 3;

export type AolErrorKind = "credentials" | "captcha" | "session" | "layout" | "network";

/** Kullanıcıya gösterilebilir ileti taşır; şifre ya da sayfa içeriği taşımaz. */
export class AolError extends Error {
  constructor(public kind: AolErrorKind, message: string) { super(message); }
}

type Page = { url: string; status: number; html: string };

/** Çerezleri kendi tutan, yönlendirmeyi elle izleyen küçük oturum (her öğrenci için yeni). */
class Session {
  private cookies = new Map<string, string>();

  private remember(response: Response) {
    for (const header of response.headers.getSetCookie()) {
      const [pair] = header.split(";");
      const eq = pair.indexOf("=");
      if (eq > 0) this.cookies.set(pair.slice(0, eq).trim(), pair.slice(eq + 1).trim());
    }
  }

  async raw(path: string, init: { method?: string; body?: string; referer?: string } = {}): Promise<{ url: string; response: Response }> {
    let url = new URL(path, BASE_URL).toString();
    let method = init.method ?? "GET";
    let body = init.body;
    for (let hop = 0; hop < 6; hop++) {
      let response: Response;
      try {
        response = await fetch(url, {
          method, body, redirect: "manual", signal: AbortSignal.timeout(TIMEOUT_MS),
          headers: {
            "User-Agent": USER_AGENT,
            "Accept-Language": "tr-TR,tr;q=0.9",
            ...(this.cookies.size ? { Cookie: [...this.cookies].map(([k, v]) => `${k}=${v}`).join("; ") } : {}),
            ...(body ? { "Content-Type": "application/x-www-form-urlencoded" } : {}),
            ...(init.referer ? { Referer: new URL(init.referer, BASE_URL).toString() } : {}),
          },
        });
      } catch {
        throw new AolError("network", "AÖL sistemine ulaşılamadı.");
      }
      this.remember(response);
      const location = response.headers.get("location");
      if (response.status >= 300 && response.status < 400 && location) {
        await response.body?.cancel();
        url = new URL(location, url).toString();
        method = "GET";
        body = undefined;
        continue;
      }
      return { url, response };
    }
    throw new AolError("network", "AÖL sistemi çok fazla yönlendirme yaptı.");
  }

  async page(path: string, init: { method?: string; form?: Record<string, string>; referer?: string } = {}): Promise<Page> {
    const { url, response } = await this.raw(path, { method: init.form ? "POST" : init.method, body: init.form && encodeFormCp1254(init.form), referer: init.referer });
    if (response.status >= 500) throw new AolError("network", `AÖL sistemi hata verdi (${response.status}).`);
    return { url, status: response.status, html: decodeCp1254(await response.arrayBuffer()) };
  }

  async bytes(path: string): Promise<Buffer> {
    const { response } = await this.raw(path);
    return Buffer.from(await response.arrayBuffer());
  }
}

const onLoginPage = (page: Page) => new URL(page.url).pathname.toLowerCase().endsWith(`/${LOGIN_PAGE}`);

async function solveCaptcha(session: Session): Promise<string | null> {
  const readings: string[][] = [];
  for (let i = 0; i < CAPTCHA_IMAGES; i++) {
    const reading = await readCaptchaImage(await session.bytes(CAPTCHA_PAGE)).catch(() => null);
    if (reading) readings.push(reading);
  }
  return voteCode(readings);
}

/** Giriş yapılmış oturum ve ilk sayfa. Şifre hatasında tekrar denenmez (hesap kilitlenmesin). */
async function login(username: string, password: string): Promise<Session> {
  for (let attempt = 1; attempt <= LOGIN_ATTEMPTS; attempt++) {
    const session = new Session();
    const form = hiddenFields((await session.page(LOGIN_PAGE)).html);
    const code = await solveCaptcha(session);
    if (!code) continue;
    // Form alan adları sitenin kendisine ait
    const page = await session.page(LOGIN_PAGE, {
      form: { ...form, txtGuvenlikKodu: code, txtKullanici: username, txtSifre: password, hdnPageMode: "2" },
      referer: LOGIN_PAGE,
    });
    if (!onLoginPage(page)) return session; // başarılı girişte başka sayfaya yönlendirir
    const message = alertMessages(page.html).join(" ");
    if (/güvenlik kod/i.test(message)) continue;
    throw new AolError("credentials", message || "AÖL girişi başarısız oldu.");
  }
  throw new AolError("captcha", `Güvenlik kodu ${LOGIN_ATTEMPTS} denemede çözülemedi.`);
}

async function logout(session: Session, page: Page) {
  try {
    await session.page(page.url, { form: { ...hiddenFields(page.html), __EVENTTARGET: "SolMenu1$lnkBtnCikis", __EVENTARGUMENT: "" } });
  } catch {
    // Çıkış başarısız olsa da oturum sunucuda zaman aşımıyla kapanır; veriyi zaten aldık
  }
}

export type AolStudent = {
  studentName: string;
  term: string;
  courses: AolCourse[];
  /** Not dökümü (başarılı + başarısız dersler, bütün dönemler); okunamadıysa null */
  transcript: AolTranscriptRow[] | null;
  credits: { earned: number; required: number | null; remainingRequiredCourses: number | null } | null;
  /** Sınav giriş belgesi oturumları; belge yayımlanmadıysa boş, okunamadıysa null */
  examSessions: AolExamSession[] | null;
  /** Okunamayan ek sayfalar (Dönem Dersleri alındıysa öğrenci yine "alındı" sayılır) */
  warnings: string[];
};

const breath = () => new Promise((r) => setTimeout(r, 300 + Math.random() * 400));

/**
 * Tek öğrenci: giriş, Dönem Dersleri, not dökümü, kredi, sınav giriş belgesi, çıkış. Dönem Dersleri zorunludur;
 * ek sayfalar okunamazsa uyarı olarak bildirilir. Kimlik, adres ve ücret sayfalarına girilmez.
 */
export async function fetchAolStudent(username: string, password: string): Promise<AolStudent> {
  const session = await login(username, password);
  let page = await session.page(TERM_COURSES_PAGE);
  if (onLoginPage(page)) throw new AolError("session", "AÖL oturumu düştü.");
  const warnings: string[] = [];
  async function extra<T>(label: string, path: string, referer: string, read: (html: string) => T): Promise<T | null> {
    try {
      await breath();
      const next = await session.page(path, { referer });
      if (onLoginPage(next) || !new URL(next.url).pathname.toLowerCase().endsWith(`/${path.toLowerCase()}`)) throw new AolLayoutError("açılmadı");
      page = next;
      return read(next.html);
    } catch (e) {
      if (e instanceof AolError && e.kind === "network") throw e;
      warnings.push(`${label} okunamadı`);
      return null;
    }
  }
  try {
    const main = parseTermCourses(page.html);
    await extra("Ders bilgileri", TAKEN_COURSES_PAGE, TERM_COURSES_PAGE, () => true);
    const passed = await extra("Başarılı dersler", PASSED_PAGE, TAKEN_COURSES_PAGE, (html) => parseTranscript(html, true));
    const failed = await extra("Başarısız dersler", FAILED_PAGE, TAKEN_COURSES_PAGE, (html) => parseTranscript(html, false));
    const credits = await extra("Kredi bilgileri", CREDITS_PAGE, TERM_COURSES_PAGE, parseCredits);
    const examSessions = await extra("Sınav giriş belgesi", EXAM_ENTRY_PAGE, TERM_COURSES_PAGE, parseExamEntry);
    return { ...main, transcript: passed && failed ? [...passed, ...failed] : null, credits, examSessions, warnings };
  } catch (e) {
    throw e instanceof AolLayoutError ? new AolError("layout", e.message) : e;
  } finally {
    await logout(session, page);
  }
}
