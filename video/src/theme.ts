import { loadFont as loadHead } from "@remotion/google-fonts/InstrumentSans";
import { loadFont as loadBody } from "@remotion/google-fonts/Lexend";

/** Uygulamanın renkleri (src/app/globals.css, açık tema). */
export const C = {
  paper: "#f5f6f3",
  surface: "#ffffff",
  graphite: "#262a2e",
  lead: "#5f656c",
  rule: "#e2e5df",
  mist: "#eceee9",
  ink: "#a03d62",
  brand50: "#f8edf1",
  brand100: "#f1d7e0",
  brand600: "#b8325a",
  brand700: "#962747",
};

/** Uygulamadaki gibi: başlıklar Instrument Sans, metin Lexend. */
export const HEAD = loadHead("normal", { weights: ["600", "700"], subsets: ["latin", "latin-ext"] }).fontFamily;
export const BODY = loadBody("normal", { weights: ["400", "500"], subsets: ["latin", "latin-ext"] }).fontFamily;

export const FPS = 30;
export const WIDTH = 1920;
export const HEIGHT = 1080;
/** Sahneler arası geçiş (kare). */
export const FADE = 15;
