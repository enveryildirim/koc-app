import { AbsoluteFill, Easing, Img, interpolate, staticFile, useCurrentFrame, useVideoConfig } from "remotion";
import { pad, SCREEN_SCENES, type Beat, type ScreenSceneSpec } from "../scenes";
import { target, union, type Box, type Shots } from "../shots";
import { BODY, C, HEAD } from "../theme";
import { AnswerRow } from "./AnswerRow";

const OUT = Easing.bezier(0.16, 1, 0.3, 1);
const IN_OUT = Easing.bezier(0.65, 0, 0.35, 1);
const clamp = { extrapolateLeft: "clamp", extrapolateRight: "clamp" } as const;

/** Ekranın video üzerindeki yeri. Masaüstü görüntüsü 1440×900, telefon 390×844 (CSS piksel). */
const DEVICE = {
  desktop: { left: 660, top: 171, width: 1180, radius: 14, bezel: 0 },
  phone: { left: 1036, top: 62, width: 429, radius: 44, bezel: 14 },
};
const CAMERA_MOVE = 1.0; // sn
const CURSOR_MOVE = 0.8; // sn
const SHOT_FADE = 0.25; // sn
const MAX_ZOOM = 2.4;

type Cam = { s: number; tx: number; ty: number };

/** Odak kutusunu görüntü alanının ortasına getiren ölçek ve kaydırma (görüntü alanı dışına taşmadan). */
function cameraFor(focus: Box | null, zoom: number | undefined, img: { width: number; height: number }, vw: number, vh: number): Cam {
  const base = vw / img.width;
  if (!focus) return { s: base, tx: 0, ty: 0 };
  const f = pad(focus, 28);
  const auto = Math.min(vw / (f.w * base), vh / (f.h * base));
  const z = Math.max(1, Math.min(zoom ?? auto, MAX_ZOOM));
  const s = base * z;
  const tx = Math.min(0, Math.max(vw - img.width * s, vw / 2 - (f.x + f.w / 2) * s));
  const ty = Math.min(0, Math.max(vh - img.height * s, vh / 2 - (f.y + f.h / 2) * s));
  return { s, tx, ty };
}

const lerp = (a: number, b: number, p: number) => a + (b - a) * p;
const lerpCam = (a: Cam, b: Cam, p: number): Cam => ({ s: lerp(a.s, b.s, p), tx: lerp(a.tx, b.tx, p), ty: lerp(a.ty, b.ty, p) });

/** Ekran görüntüsü sahnesi: solda başlık ve açıklama, sağda kamera, imleç ve vurgu ile ekran. */
export const ScreenScene: React.FC<{ spec: ScreenSceneSpec; shots: Shots }> = ({ spec, shots }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const t = frame / fps;
  const dev = DEVICE[spec.device];
  const first = spec.beats.find((b) => b.shot)?.shot;
  if (!first || !shots[first]) throw new Error(`Görüntü yok: ${first}. Önce npm run capture.`);
  const img = shots[first];
  const vw = dev.width;
  const vh = (img.height * vw) / img.width;
  const box = (ref: string) => target(shots, ref);

  // Kamera: her odak adımı bir öncekinden yumuşakça geçer
  const full = cameraFor(null, undefined, img, vw, vh);
  let cam = full;
  for (const b of spec.beats) {
    if (!b.focus || t < b.at) continue;
    const goal = b.focus === "all" ? full : cameraFor(union(b.focus.map(box)), b.zoom, img, vw, vh);
    cam = lerpCam(cam, goal, interpolate(t, [b.at, b.at + CAMERA_MOVE], [0, 1], { ...clamp, easing: IN_OUT }));
  }
  const toScreen = (b: Box): Box => ({ x: cam.tx + b.x * cam.s, y: cam.ty + b.y * cam.s, w: b.w * cam.s, h: b.h * cam.s });

  const shotBeats = spec.beats.filter((b): b is Beat & { shot: string } => !!b.shot);
  const highlightBeat = [...spec.beats].reverse().find((b) => b.highlight && t >= b.at);
  const cursorBeats = spec.beats.filter((b): b is Beat & { cursor: string } => !!b.cursor);

  return (
    <AbsoluteFill style={{ backgroundColor: C.surface, fontFamily: BODY, color: C.graphite }}>
      <Caption spec={spec} t={t} />
      <div
        style={{
          position: "absolute",
          left: dev.left - dev.bezel,
          top: dev.top - dev.bezel,
          padding: dev.bezel,
          borderRadius: dev.radius + dev.bezel,
          backgroundColor: spec.device === "phone" ? C.graphite : "transparent",
          boxShadow: "0 30px 80px rgba(38,42,46,0.16), 0 6px 18px rgba(38,42,46,0.08)",
          opacity: interpolate(t, [0, 0.5], [0, 1], clamp),
          translate: `0px ${interpolate(t, [0, 0.7], [24, 0], { ...clamp, easing: OUT })}px`,
        }}
      >
        <div style={{ position: "relative", width: vw, height: vh, overflow: "hidden", borderRadius: dev.radius, backgroundColor: C.surface, outline: spec.device === "desktop" ? `1px solid ${C.rule}` : undefined }}>
          {shotBeats.map((b, i) => (
            <Img
              key={b.shot}
              src={staticFile(`shots/${shots[b.shot].file}`)}
              style={{
                position: "absolute",
                left: cam.tx,
                top: cam.ty,
                width: img.width * cam.s,
                height: img.height * cam.s,
                opacity: i === 0 ? 1 : interpolate(t, [b.at, b.at + SHOT_FADE], [0, 1], clamp),
              }}
            />
          ))}
          {highlightBeat?.highlight?.map((ref) => (
            <Highlight key={ref} box={toScreen(box(ref))} appear={interpolate(t, [highlightBeat.at, highlightBeat.at + 0.35], [0, 1], { ...clamp, easing: OUT })} />
          ))}
          {cursorBeats.length > 0 && <Pointer beats={cursorBeats} t={t} at={(ref) => toScreen(box(ref))} vw={vw} vh={vh} touch={spec.device === "phone"} />}
        </div>
      </div>
    </AbsoluteFill>
  );
};

/** Sol sütun: adım göstergesi, kimin ekranı, başlık ve açıklama. */
const Caption: React.FC<{ spec: ScreenSceneSpec; t: number }> = ({ spec, t }) => {
  const index = SCREEN_SCENES.findIndex((s) => s.id === spec.id);
  const rise = (from: number) => ({
    opacity: interpolate(t, [from, from + 0.6], [0, 1], clamp),
    translate: `0px ${interpolate(t, [from, from + 0.8], [28, 0], { ...clamp, easing: OUT })}px`,
  });
  return (
    <div style={{ position: "absolute", left: 110, top: 0, bottom: 0, width: 480, display: "flex", flexDirection: "column", justifyContent: "center", gap: 28 }}>
      <div style={{ display: "flex", alignItems: "center", gap: 18, ...rise(0.1) }}>
        <AnswerRow size={18} count={SCREEN_SCENES.length} fill={SCREEN_SCENES.map((_, i) => (i < index ? 0.42 : i === index ? interpolate(t, [0.3, 0.8], [0, 1], { ...clamp, easing: OUT }) : 0))} />
        <span style={{ fontSize: 26, fontWeight: 500, color: C.ink, letterSpacing: 0.4 }}>{spec.who}</span>
      </div>
      <h1 style={{ margin: 0, fontFamily: HEAD, fontWeight: 700, fontSize: 66, lineHeight: 1.04, letterSpacing: -1, ...rise(0.2) }}>{spec.title}</h1>
      <p style={{ margin: 0, fontSize: 30, lineHeight: 1.45, color: C.lead, ...rise(0.4) }}>{spec.text}</p>
    </div>
  );
};

/** Vurgu çerçevesi (ekran koordinatı). */
const Highlight: React.FC<{ box: Box; appear: number }> = ({ box, appear }) => {
  const p = 8 + (1 - appear) * 10;
  return (
    <div
      style={{
        position: "absolute",
        left: box.x - p,
        top: box.y - p,
        width: box.w + 2 * p,
        height: box.h + 2 * p,
        borderRadius: 12,
        border: `4px solid ${C.brand600}`,
        boxShadow: `0 0 0 8px rgba(184,50,90,0.14)`,
        opacity: appear,
      }}
    />
  );
};

/**
 * İmleç (masaüstü) ya da parmak izi (telefon). Her adımda hedefin ortasına CURSOR_MOVE sürede gider; click ise varınca basar.
 * Konumlar o anki kameraya göre hesaplanır, kamera hareket etse de imleç hedefte kalır.
 */
const Pointer: React.FC<{ beats: (Beat & { cursor: string })[]; t: number; at: (ref: string) => Box; vw: number; vh: number; touch: boolean }> = ({ beats, t, at, vw, vh, touch }) => {
  const center = (ref: string) => {
    const b = at(ref);
    return { x: b.x + b.w / 2, y: b.y + b.h / 2 };
  };
  const start = { x: vw * 0.72, y: vh * 0.92 };
  let pos = start;
  for (const b of beats) {
    const p = interpolate(t, [b.at - CURSOR_MOVE, b.at], [0, 1], { ...clamp, easing: IN_OUT });
    if (p <= 0) break;
    const goal = center(b.cursor);
    pos = { x: lerp(pos.x, goal.x, p), y: lerp(pos.y, goal.y, p) };
  }
  const firstAt = beats[0].at;
  const lastAt = beats[beats.length - 1].at;
  const visible = interpolate(t, [firstAt - CURSOR_MOVE - 0.4, firstAt - CURSOR_MOVE, lastAt + 0.6, lastAt + 1.0], [0, 1, 1, 0], clamp);
  // Tıklama: basma (küçülme) ve yayılan halka
  const click = beats.filter((b) => b.click).map((b) => t - b.at).find((d) => d >= 0 && d < 0.5);
  const press = click === undefined ? 1 : interpolate(click, [0, 0.08, 0.22], [1, 0.82, 1], clamp);
  const ring = click === undefined ? null : click;

  return (
    <div style={{ position: "absolute", left: 0, top: 0, opacity: visible }}>
      {ring !== null && (
        <div
          style={{
            position: "absolute",
            left: pos.x - 34,
            top: pos.y - 34,
            width: 68,
            height: 68,
            borderRadius: 34,
            border: `3px solid ${C.brand600}`,
            scale: interpolate(ring, [0, 0.5], [0.3, 1.2], clamp),
            opacity: interpolate(ring, [0, 0.5], [0.9, 0], clamp),
          }}
        />
      )}
      {touch ? (
        <div
          style={{
            position: "absolute",
            left: pos.x - 26,
            top: pos.y - 26,
            width: 52,
            height: 52,
            borderRadius: 26,
            backgroundColor: "rgba(38,42,46,0.28)",
            border: "3px solid rgba(255,255,255,0.9)",
            scale: press,
          }}
        />
      ) : (
        <svg width={34} height={44} viewBox="0 0 17 22" style={{ position: "absolute", left: pos.x - 3, top: pos.y - 2, scale: press, transformOrigin: "3px 2px", filter: "drop-shadow(0 2px 3px rgba(0,0,0,0.3))" }}>
          <path d="M1.5 1.5 L1.5 17.5 L5.6 13.6 L8.4 20.2 L11.2 19 L8.5 12.6 L14.2 12.6 Z" fill="#fff" stroke={C.graphite} strokeWidth={1.4} strokeLinejoin="round" />
        </svg>
      )}
    </div>
  );
};
