import { C } from "../theme";

/**
 * DersTakip işareti (src/shared/ui/Logo.tsx): optik formdaki bir cevap satırı.
 * fill: her dairenin dolma oranı (0–1); verilmezse yalnızca `marked` dolu.
 */
export const AnswerRow: React.FC<{ size: number; count?: number; marked?: number; fill?: number[] }> = ({ size, count = 5, marked = 2, fill }) => {
  const gap = size * 0.45;
  const w = count * size + (count - 1) * gap;
  const stroke = Math.max(1.25, size * 0.12);
  return (
    <svg width={w} height={size} viewBox={`0 0 ${w} ${size}`}>
      {Array.from({ length: count }, (_, i) => {
        const f = fill ? fill[i] ?? 0 : i === marked ? 1 : 0;
        const cx = size / 2 + i * (size + gap);
        const r = size / 2 - stroke / 2;
        return (
          <g key={i}>
            <circle cx={cx} cy={size / 2} r={r} fill="none" stroke={f > 0 ? C.graphite : C.ink} strokeWidth={stroke} />
            {f > 0 && <circle cx={cx} cy={size / 2} r={r * f} fill={C.graphite} />}
          </g>
        );
      })}
    </svg>
  );
};
