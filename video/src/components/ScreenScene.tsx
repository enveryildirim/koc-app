import { AbsoluteFill, Easing, interpolate, useCurrentFrame, useVideoConfig } from "remotion";
import { SCREEN_SCENES, type ScreenSceneSpec } from "../scenes";
import type { Shots } from "../shots";
import { BODY, C, HEAD } from "../theme";
import { AnswerRow } from "./AnswerRow";
import { Screen } from "./Screen";

const OUT = Easing.bezier(0.16, 1, 0.3, 1);
const clamp = { extrapolateLeft: "clamp", extrapolateRight: "clamp" } as const;

/** Tanıtım videosunun ekran sahnesi: solda başlık ve açıklama, sağda ekran. */
export const ScreenScene: React.FC<{ spec: ScreenSceneSpec; shots: Shots }> = ({ spec, shots }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  return (
    <AbsoluteFill style={{ backgroundColor: C.surface, fontFamily: BODY, color: C.graphite }}>
      <Caption spec={spec} t={frame / fps} />
      <Screen device={spec.device} beats={spec.beats} shots={shots} dir="shots" />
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
        <span style={{ fontSize: 26, fontWeight: 500, color: C.ink, letterSpacing: 0.4, whiteSpace: "nowrap" }}>{spec.who}</span>
      </div>
      <h1 style={{ margin: 0, fontFamily: HEAD, fontWeight: 700, fontSize: 66, lineHeight: 1.04, letterSpacing: -1, ...rise(0.2) }}>{spec.title}</h1>
      <p style={{ margin: 0, fontSize: 30, lineHeight: 1.45, color: C.lead, ...rise(0.4) }}>{spec.text}</p>
    </div>
  );
};

