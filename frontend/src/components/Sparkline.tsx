import type { ColorScheme } from "../types/stock";
import { getTrendColors } from "../utils/format";

interface Props {
  points: number[];
  change: number | null;
  scheme: ColorScheme;
}

export function Sparkline({ points, change, scheme }: Props) {
  if (!points || points.length < 2) {
    return <div className="h-8 w-16 rounded bg-slate-800/40" />;
  }

  const width = 68;
  const height = 30;
  const pad = 2;

  const min = Math.min(...points);
  const max = Math.max(...points);
  const span = max - min || 1;

  const coords = points.map((val, idx) => {
    const x = pad + (idx / (points.length - 1)) * (width - pad * 2);
    const y = height - pad - ((val - min) / span) * (height - pad * 2);
    return `${x.toFixed(1)},${y.toFixed(1)}`;
  });

  const colors = getTrendColors(scheme);
  const stroke =
    change === null || change === 0
      ? "#94a3b8"
      : change > 0
      ? colors.upHex
      : colors.downHex;

  return (
    <svg
      viewBox={`0 0 ${width} ${height}`}
      className="h-8 w-[68px] shrink-0 overflow-visible"
      aria-hidden="true"
    >
      <polyline
        fill="none"
        stroke={stroke}
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
        points={coords.join(" ")}
      />
    </svg>
  );
}
