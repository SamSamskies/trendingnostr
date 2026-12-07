import { formatCompactNumber } from "../ask-ai-chart";

// Matches MAX_PIE_SLICES (8) so capped pie charts never repeat slice colors.
const SERIES_COLORS = [
  "#b45309",
  "#3f6212",
  "#1d5d7a",
  "#9f4a54",
  "#6d5a8a",
  "#8c6d1f",
  "#475569",
  "#2d6a4f",
];

export function seriesColor(index: number): string {
  return SERIES_COLORS[index % SERIES_COLORS.length];
}

export function truncateLabel(label: string, maxChars: number): string {
  return label.length > maxChars ? `${label.slice(0, maxChars - 1)}…` : label;
}

export function Gridlines({
  ticks,
  x1,
  x2,
  yForTick,
}: {
  ticks: number[];
  x1: number;
  x2: number;
  yForTick: (tick: number) => number;
}) {
  return (
    <g aria-hidden="true">
      {ticks.map((tick, i) => {
        const y = yForTick(tick);
        return (
          <g key={i}>
            <line
              x1={x1}
              x2={x2}
              y1={y}
              y2={y}
              className="ask-ai-chart-grid"
            />
            <text
              x={x1 - 6}
              y={y + 3}
              textAnchor="end"
              className="ask-ai-chart-axis"
            >
              {formatCompactNumber(tick)}
            </text>
          </g>
        );
      })}
    </g>
  );
}
