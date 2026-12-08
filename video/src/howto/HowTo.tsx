import { linearTiming, TransitionSeries } from "@remotion/transitions";
import { fade } from "@remotion/transitions/fade";
import { Fragment } from "react";
import { AbsoluteFill, Easing, interpolate, useCurrentFrame, useVideoConfig } from "remotion";
import { AnswerRow } from "../components/AnswerRow";
import { Screen } from "../components/Screen";
import type { Shots } from "../shots";
import { BODY, C, FADE, FPS, HEAD } from "../theme";
import type { HowToSegment, HowToSpec } from "./types";

export type HowToProps = { spec: HowToSpec; shots: Shots | null };

const INTRO = 2.6;
const OUTRO = 3.2;
const OUT = Easing.bezier(0.16, 1, 0.3, 1);
const clamp = { extrapolateLeft: "clamp", extrapolateRight: "clamp" } as const;

/** Toplam süre (kare): açılış + bölümler + kapanış, eksi geçişlerin örtüşmesi. */
export function howToDuration(spec: HowToSpec) {
  const seconds = INTRO + spec.segments.reduce((s, x) => s + x.seconds, 0) + OUTRO;
  return Math.round(seconds * FPS) - (spec.segments.length + 1) * FADE;
}

/** Bölüm başında etkin adım: önceki bölümlerde verilen son adım (yoksa 1). */
function startStep(spec: HowToSpec, index: number) {
  let step = 1;
  for (const seg of spec.segments.slice(0, index)) for (const b of seg.beats) if (b.step) step = b.step;
  return step;
}

/** Nasıl yapılır videosu (30–45 sn, sessiz): iş adı, adım adım ekran, kapanışta yardım düğmesi hatırlatması. */
export const HowTo: React.FC<HowToProps> = ({ spec, shots }) => {
  if (!shots) throw new Error("Ekran görüntüleri yüklenmedi (public/howto/howto.json). Önce npm run capture:howto.");
  const transition = <TransitionSeries.Transition presentation={fade()} timing={linearTiming({ durationInFrames: FADE })} />;
  return (
    <TransitionSeries>
      <TransitionSeries.Sequence name="Açılış" durationInFrames={Math.round(INTRO * FPS)}>
        <Intro spec={spec} />
      </TransitionSeries.Sequence>
      {spec.segments.map((seg, i) => (
        <Fragment key={i}>
          {transition}
          <TransitionSeries.Sequence name={`Bölüm ${i + 1}`} durationInFrames={Math.round(seg.seconds * FPS)}>
            <Segment spec={spec} seg={seg} from={startStep(spec, i)} shots={shots} first={i === 0} />
          </TransitionSeries.Sequence>
        </Fragment>
      ))}
      {transition}
      <TransitionSeries.Sequence name="Kapanış" durationInFrames={Math.round(OUTRO * FPS)}>
        <Outro />
      </TransitionSeries.Sequence>
    </TransitionSeries>
  );
};

const useT = () => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  return frame / fps;
};

const rise = (t: number, from: number, dy = 28) => ({
  opacity: interpolate(t, [from, from + 0.5], [0, 1], clamp),
  translate: `0px ${interpolate(t, [from, from + 0.7], [dy, 0], { ...clamp, easing: OUT })}px`,
});

const Intro: React.FC<{ spec: HowToSpec }> = ({ spec }) => {
  const t = useT();
  return (
    <AbsoluteFill style={{ backgroundColor: C.surface, fontFamily: BODY, color: C.graphite, justifyContent: "center", paddingLeft: 220 }}>
      <div style={{ display: "flex", alignItems: "center", gap: 22, ...rise(t, 0) }}>
        <AnswerRow size={26} fill={[0, 0, interpolate(t, [0.3, 0.8], [0, 1], { ...clamp, easing: OUT }), 0, 0]} />
        <span style={{ fontSize: 34, fontWeight: 500, color: C.ink }}>Nasıl yapılır</span>
      </div>
      <h1 style={{ margin: "30px 0 0", fontFamily: HEAD, fontWeight: 700, fontSize: 118, lineHeight: 1.02, letterSpacing: -2.5, maxWidth: 1450, ...rise(t, 0.15) }}>{spec.title}</h1>
      <div style={{ marginTop: 30, fontSize: 36, color: C.lead, ...rise(t, 0.4) }}>
        {spec.who} · {spec.steps.length} adım
      </div>
    </AbsoluteFill>
  );
};

const Outro: React.FC = () => {
  const t = useT();
  return (
    <AbsoluteFill style={{ backgroundColor: C.surface, fontFamily: BODY, color: C.graphite, alignItems: "center", justifyContent: "center", gap: 34 }}>
      <div style={{ display: "flex", alignItems: "center", gap: 26, fontSize: 50, ...rise(t, 0) }}>
        <span>Takıldığınızda sayfadaki</span>
        <span style={{ display: "inline-flex", width: 76, height: 76, borderRadius: 38, border: `4px solid ${C.graphite}`, alignItems: "center", justifyContent: "center", fontFamily: HEAD, fontWeight: 700, fontSize: 46 }}>?</span>
        <span>düğmesine basın.</span>
      </div>
      <div style={{ fontSize: 32, color: C.lead, ...rise(t, 0.3) }}>Her sayfanın kısa yardımı ve videosu orada.</div>
      <div style={{ position: "absolute", bottom: 64, fontSize: 24, color: C.lead, ...rise(t, 0.8, 12) }}>DersTakip · Videodaki adlar örnek veridir.</div>
    </AbsoluteFill>
  );
};

/** Ekran bölümü: solda iş adı ve adımlar (etkin adım vurgulu), sağda ekran. */
const Segment: React.FC<{ spec: HowToSpec; seg: HowToSegment; from: number; shots: Shots; first: boolean }> = ({ spec, seg, from, shots, first }) => {
  const t = useT();
  const stepBeats = seg.beats.filter((b) => b.step);
  const current = [...stepBeats].reverse().find((b) => t >= b.at);
  const active = current?.step ?? from;
  // Adım değiştiği an (vurgunun kayması için)
  const changedAt = current?.at ?? -1;
  const enter = first ? (from: number) => rise(t, from) : () => ({});
  return (
    <AbsoluteFill style={{ backgroundColor: C.surface, fontFamily: BODY, color: C.graphite }}>
      <div style={{ position: "absolute", left: 110, top: 0, bottom: 0, width: 500, display: "flex", flexDirection: "column", justifyContent: "center" }}>
        <div style={{ fontSize: 24, fontWeight: 500, color: C.ink, letterSpacing: 0.3, ...enter(0.05) }}>{spec.who}</div>
        <h1 style={{ margin: "14px 0 40px", fontFamily: HEAD, fontWeight: 700, fontSize: 56, lineHeight: 1.05, letterSpacing: -1, ...enter(0.1) }}>{spec.title}</h1>
        <ol style={{ margin: 0, padding: 0, listStyle: "none", display: "flex", flexDirection: "column", gap: 22 }}>
          {spec.steps.map((text, i) => {
            const n = i + 1;
            const on = n === active;
            const done = n < active;
            const glow = on ? interpolate(t, [changedAt, changedAt + 0.4], [0, 1], { ...clamp, easing: OUT }) : 0;
            return (
              <li key={n} style={{ display: "flex", gap: 20, alignItems: "flex-start", ...enter(0.25 + i * 0.08) }}>
                <span
                  style={{
                    flex: "none",
                    width: 44,
                    height: 44,
                    borderRadius: 22,
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    fontFamily: HEAD,
                    fontWeight: 700,
                    fontSize: 24,
                    color: on || done ? C.surface : C.lead,
                    backgroundColor: on ? C.brand600 : done ? C.graphite : "transparent",
                    border: on || done ? "none" : `2.5px solid ${C.rule}`,
                    scale: on ? 1 + 0.12 * (1 - glow) : 1,
                  }}
                >
                  {done ? "✓" : n}
                </span>
                <span style={{ fontSize: 30, lineHeight: 1.35, paddingTop: 2, color: on ? C.graphite : C.lead, fontWeight: on ? 500 : 400, opacity: on || done ? 1 : 0.75 }}>{text}</span>
              </li>
            );
          })}
        </ol>
      </div>
      <Screen device={seg.device} beats={seg.beats} shots={shots} dir="howto" />
    </AbsoluteFill>
  );
};
