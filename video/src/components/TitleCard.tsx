import { AbsoluteFill, Easing, interpolate, useCurrentFrame, useVideoConfig } from "remotion";
import { BODY, C, HEAD } from "../theme";
import { AnswerRow } from "./AnswerRow";

const OUT = Easing.bezier(0.16, 1, 0.3, 1);
const clamp = { extrapolateLeft: "clamp", extrapolateRight: "clamp" } as const;

/**
 * Açılış ve kapanış kartı: logo (cevap satırında bir şık dolar), ad, başlık ve alt satır.
 */
export const TitleCard: React.FC<{ title: string; lines: string[]; note?: string }> = ({ title, lines, note }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const t = frame / fps;
  const rise = (from: number) => ({
    opacity: interpolate(t, [from, from + 0.6], [0, 1], clamp),
    translate: `0px ${interpolate(t, [from, from + 0.8], [30, 0], { ...clamp, easing: OUT })}px`,
  });
  const fill = interpolate(t, [0.5, 1.0], [0, 1], { ...clamp, easing: OUT });

  return (
    <AbsoluteFill style={{ backgroundColor: C.surface, fontFamily: BODY, color: C.graphite, alignItems: "center", justifyContent: "center" }}>
      <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 34 }}>
        <div style={rise(0)}>
          <AnswerRow size={46} fill={[0, 0, fill, 0, 0]} />
        </div>
        <div style={{ fontFamily: HEAD, fontWeight: 700, fontSize: 150, lineHeight: 1, letterSpacing: -3, ...rise(0.15) }}>{title}</div>
        {lines.map((line, i) => (
          <div key={line} style={{ fontSize: i === 0 ? 46 : 32, color: i === 0 ? C.graphite : C.lead, textAlign: "center", maxWidth: 1300, lineHeight: 1.35, ...rise(0.45 + i * 0.2) }}>
            {line}
          </div>
        ))}
      </div>
      {note && <div style={{ position: "absolute", bottom: 64, fontSize: 24, color: C.lead, ...rise(1.0) }}>{note}</div>}
    </AbsoluteFill>
  );
};
