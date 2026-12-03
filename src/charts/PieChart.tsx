import {
  formatChartValue,
  formatCompactNumber,
  type ChartSpec,
} from "../ask-ai-chart";
import { seriesColor, truncateLabel } from "./shared";

function polarToCartesian(cx: number, cy: number, r: number, angleRad: number) {
  return {
    x: cx + r * Math.cos(angleRad),
    y: cy + r * Math.sin(angleRad),
  };
}

function donutArcPath(
  cx: number,
  cy: number,
  outerR: number,
  innerR: number,
  startAngle: number,
  endAngle: number
): string {
  const largeArc = endAngle - startAngle > Math.PI ? 1 : 0;
  const p1 = polarToCartesian(cx, cy, outerR, startAngle);
  const p2 = polarToCartesian(cx, cy, outerR, endAngle);
  const p3 = polarToCartesian(cx, cy, innerR, endAngle);
  const p4 = polarToCartesian(cx, cy, innerR, startAngle);
  return [
    `M ${p1.x.toFixed(2)} ${p1.y.toFixed(2)}`,
    `A ${outerR} ${outerR} 0 ${largeArc} 1 ${p2.x.toFixed(2)} ${p2.y.toFixed(2)}`,
    `L ${p3.x.toFixed(2)} ${p3.y.toFixed(2)}`,
    `A ${innerR} ${innerR} 0 ${largeArc} 0 ${p4.x.toFixed(2)} ${p4.y.toFixed(2)}`,
    "Z",
  ].join(" ");
}

export function PieChart({
  spec,
  activeIndex,
  onHover,
}: {
  spec: ChartSpec;
  activeIndex: number | null;
  onHover: (index: number | null) => void;
}) {
  const { data, unit } = spec;
  const total = data.reduce((sum, d) => sum + d.value, 0);
  const size = 148;
  const cx = size / 2;
  const cy = size / 2;
  const outerR = 62;
  const innerR = 37;

  let cursor = -Math.PI / 2;
  const slices = data.map((datum, i) => {
    const share = datum.value / total;
    const sweep = share * Math.PI * 2;
    const start = cursor;
    const end = cursor + sweep;
    cursor = end;
    return {
      datum,
      index: i,
      share,
      start,
      end,
      color: seriesColor(i),
    };
  });

  const activeSlice = activeIndex !== null ? slices[activeIndex] : undefined;

  return (
    <div
      className="ask-ai-pie-layout"
      onMouseLeave={() => onHover(null)}
    >
      <svg
        className="ask-ai-pie-svg"
        viewBox={`0 0 ${size} ${size}`}
        aria-hidden="true"
      >
        {slices.map((slice) => {
          if (slice.datum.value <= 0) return null;
          const dimmed = activeIndex !== null && activeIndex !== slice.index;
          const pct = Math.round(slice.share * 100);
          return (
            <g
              key={`${slice.datum.label}-${slice.index}`}
              className="ask-ai-chart-item"
              opacity={dimmed ? 0.45 : 1}
              onMouseEnter={() => onHover(slice.index)}
            >
              <title>{`${slice.datum.label}: ${formatChartValue(slice.datum.value, unit)} (${pct}%)`}</title>
              {slice.share >= 0.9999 ? (
                <path
                  d={`M ${cx} ${cy - outerR} A ${outerR} ${outerR} 0 1 1 ${cx - 0.01} ${cy - outerR} Z M ${cx} ${cy - innerR} A ${innerR} ${innerR} 0 1 0 ${cx - 0.01} ${cy - innerR} Z`}
                  fill={slice.color}
                  fillRule="evenodd"
                />
              ) : (
                <path
                  d={donutArcPath(cx, cy, outerR, innerR, slice.start, slice.end)}
                  fill={slice.color}
                />
              )}
            </g>
          );
        })}
        <text
          x={cx}
          y={cy - 2}
          textAnchor="middle"
          className="ask-ai-pie-center-val"
        >
          {activeSlice
            ? `${Math.round(activeSlice.share * 100)}%`
            : formatCompactNumber(total)}
        </text>
        <text
          x={cx}
          y={cy + 12}
          textAnchor="middle"
          className="ask-ai-pie-center-sub"
        >
          {activeSlice ? truncateLabel(activeSlice.datum.label, 11) : unit || "total"}
        </text>
      </svg>
      <ul className="ask-ai-pie-legend">
        {slices.map((slice) => {
          const dimmed = activeIndex !== null && activeIndex !== slice.index;
          const pct = Math.round(slice.share * 100);
          return (
            <li
              key={`${slice.datum.label}-${slice.index}`}
              className={`ask-ai-pie-legend-item${dimmed ? " dimmed" : ""}`}
              tabIndex={0}
              onMouseEnter={() => onHover(slice.index)}
              onFocus={() => onHover(slice.index)}
              onBlur={() => onHover(null)}
            >
              <span
                className="ask-ai-pie-swatch"
                style={{ backgroundColor: slice.color }}
                aria-hidden="true"
              />
              <span className="ask-ai-pie-label" title={slice.datum.label}>
                {slice.datum.label}
              </span>
              <span className="ask-ai-pie-val">
                {formatChartValue(slice.datum.value, unit)} · {pct}%
              </span>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
