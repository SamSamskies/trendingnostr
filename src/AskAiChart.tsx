import { useId, useState } from "react";
import {
  formatChartValue,
  formatCompactNumber,
  isVerticalBarChart,
  type ChartSpec,
} from "./ask-ai-chart";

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

function seriesColor(index: number): string {
  return SERIES_COLORS[index % SERIES_COLORS.length];
}

function truncateLabel(label: string, maxChars: number): string {
  return label.length > maxChars ? `${label.slice(0, maxChars - 1)}…` : label;
}

function BarChart({
  spec,
  vertical,
  activeIndex,
  onHover,
}: {
  spec: ChartSpec;
  vertical: boolean;
  activeIndex: number | null;
  onHover: (index: number | null) => void;
}) {
  const { data, unit } = spec;

  if (vertical) {
    const width = 340;
    const height = 176;
    const padTop = 18;
    const padBottom = 30;
    const padLeft = 40;
    const padRight = 10;
    const plotW = width - padLeft - padRight;
    const plotH = height - padTop - padBottom;
    const rawMax = Math.max(...data.map((d) => d.value));
    const maxVal = rawMax > 0 ? rawMax : 1;
    const step = plotW / data.length;
    const barW = Math.min(36, Math.max(14, step * 0.58));
    const ticks = [0, maxVal / 2, maxVal];

    return (
      <svg
        className="ask-ai-chart-svg"
        viewBox={`0 0 ${width} ${height}`}
        role="group"
        aria-label={spec.title ? `${spec.title} bar chart` : "Bar chart"}
        onMouseLeave={() => onHover(null)}
      >
        <g aria-hidden="true">
          {ticks.map((tick, i) => {
            const y = padTop + plotH - (tick / maxVal) * plotH;
            return (
              <g key={i}>
                <line
                  x1={padLeft}
                  x2={width - padRight}
                  y1={y}
                  y2={y}
                  className="ask-ai-chart-grid"
                />
                <text
                  x={padLeft - 6}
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
        {data.map((datum, i) => {
          const barH =
            datum.value === 0 ? 0 : Math.max(2, (datum.value / maxVal) * plotH);
          const colX = padLeft + i * step;
          const x = colX + (step - barW) / 2;
          const y = padTop + plotH - barH;
          const dimmed = activeIndex !== null && activeIndex !== i;
          const accessibleText = `${datum.label}: ${formatChartValue(datum.value, unit)}`;
          return (
            <g
              key={`${datum.label}-${i}`}
              className="ask-ai-chart-item"
              opacity={dimmed ? 0.45 : 1}
              tabIndex={0}
              role="graphics-symbol"
              aria-label={accessibleText}
              onMouseEnter={() => onHover(i)}
              onFocus={() => onHover(i)}
              onBlur={() => onHover(null)}
            >
              <title>{accessibleText}</title>
              <rect
                x={colX}
                y={padTop}
                width={step}
                height={plotH + padBottom}
                fill="transparent"
              />
              {barH > 0 ? (
                <rect
                  x={x}
                  y={y}
                  width={barW}
                  height={barH}
                  rx={3}
                  fill={seriesColor(0)}
                />
              ) : null}
              <text
                x={x + barW / 2}
                y={height - 10}
                textAnchor="middle"
                className="ask-ai-chart-axis"
                aria-hidden="true"
              >
                {truncateLabel(datum.label, 10)}
              </text>
            </g>
          );
        })}
      </svg>
    );
  }

  // Horizontal bars: readable for longer labels, many items, or negative values.
  const hasNegative = data.some((d) => d.value < 0);
  const minVal = Math.min(0, ...data.map((d) => d.value));
  const maxVal = Math.max(0, ...data.map((d) => d.value));
  const span = maxVal - minVal || 1;
  const zeroPct = ((0 - minVal) / span) * 100;

  return (
    <div
      className="ask-ai-hbar-list"
      onMouseLeave={() => onHover(null)}
    >
      {data.map((datum, i) => {
        const startPct =
          datum.value >= 0
            ? zeroPct
            : ((datum.value - minVal) / span) * 100;
        const widthPct =
          datum.value === 0
            ? 0
            : Math.max(1.5, (Math.abs(datum.value) / span) * 100);
        const dimmed = activeIndex !== null && activeIndex !== i;
        return (
          <div
            key={`${datum.label}-${i}`}
            className={`ask-ai-hbar-row${dimmed ? " dimmed" : ""}`}
            tabIndex={0}
            onMouseEnter={() => onHover(i)}
            onFocus={() => onHover(i)}
            onBlur={() => onHover(null)}
          >
            <div className="ask-ai-hbar-head">
              <span className="ask-ai-hbar-label" title={datum.label}>
                {datum.label}
              </span>
              <span className="ask-ai-hbar-val">
                {formatChartValue(datum.value, unit)}
              </span>
            </div>
            <div className="ask-ai-hbar-track" aria-hidden="true">
              {hasNegative ? (
                <span
                  className="ask-ai-hbar-zero"
                  style={{ left: `${zeroPct}%` }}
                />
              ) : null}
              {widthPct > 0 ? (
                <span
                  className="ask-ai-hbar-fill"
                  style={{
                    left: `${startPct}%`,
                    width: `${widthPct}%`,
                    backgroundColor:
                      datum.value < 0 ? "var(--danger)" : seriesColor(0),
                  }}
                />
              ) : null}
            </div>
          </div>
        );
      })}
    </div>
  );
}

function LineChart({
  spec,
  activeIndex,
  onHover,
}: {
  spec: ChartSpec;
  activeIndex: number | null;
  onHover: (index: number | null) => void;
}) {
  const gradId = useId();
  const { data, unit } = spec;
  const width = 340;
  const height = 176;
  const padTop = 16;
  const padBottom = 30;
  const padLeft = 42;
  const padRight = 14;
  const plotW = width - padLeft - padRight;
  const plotH = height - padTop - padBottom;

  const rawMin = Math.min(...data.map((d) => d.value));
  const rawMax = Math.max(...data.map((d) => d.value));
  const minVal = rawMin === rawMax ? Math.min(0, rawMin) : rawMin;
  const maxVal = rawMin === rawMax ? Math.max(1, rawMax * 1.1) : rawMax;
  const span = maxVal - minVal || 1;

  const points = data.map((datum, i) => {
    const x =
      data.length === 1
        ? padLeft + plotW / 2
        : padLeft + (i / (data.length - 1)) * plotW;
    const y = padTop + plotH - ((datum.value - minVal) / span) * plotH;
    return { x, y, datum };
  });

  const polyline = points
    .map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`)
    .join(" ");
  const areaPath =
    points.length > 1
      ? `M ${points[0].x.toFixed(1)} ${(padTop + plotH).toFixed(1)} ` +
        points.map((p) => `L ${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join(" ") +
        ` L ${points[points.length - 1].x.toFixed(1)} ${(padTop + plotH).toFixed(1)} Z`
      : "";

  const yTicks = [minVal, minVal + span / 2, maxVal];
  const xLabelIndices =
    data.length <= 4
      ? data.map((_, i) => i)
      : [0, Math.floor((data.length - 1) / 2), data.length - 1];

  const activePoint = activeIndex !== null ? points[activeIndex] : undefined;

  return (
    <svg
      className="ask-ai-chart-svg"
      viewBox={`0 0 ${width} ${height}`}
      role="group"
      aria-label={spec.title ? `${spec.title} line chart` : "Line chart"}
      onMouseLeave={() => onHover(null)}
    >
      <defs>
        <linearGradient id={gradId} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={seriesColor(0)} stopOpacity="0.22" />
          <stop offset="100%" stopColor={seriesColor(0)} stopOpacity="0.01" />
        </linearGradient>
      </defs>
      <g aria-hidden="true">
        {yTicks.map((tick, i) => {
          const y = padTop + plotH - ((tick - minVal) / span) * plotH;
          return (
            <g key={i}>
              <line
                x1={padLeft}
                x2={width - padRight}
                y1={y}
                y2={y}
                className="ask-ai-chart-grid"
              />
              <text
                x={padLeft - 6}
                y={y + 3}
                textAnchor="end"
                className="ask-ai-chart-axis"
              >
                {formatCompactNumber(tick)}
              </text>
            </g>
          );
        })}
        {areaPath ? <path d={areaPath} fill={`url(#${gradId})`} /> : null}
        {activePoint ? (
          <line
            x1={activePoint.x}
            x2={activePoint.x}
            y1={padTop}
            y2={padTop + plotH}
            className="ask-ai-chart-crosshair"
          />
        ) : null}
        {points.length > 1 ? (
          <polyline
            fill="none"
            stroke={seriesColor(0)}
            strokeWidth={2}
            strokeLinejoin="round"
            strokeLinecap="round"
            points={polyline}
          />
        ) : null}
        {xLabelIndices.map((idx) => {
          const p = points[idx];
          const anchor =
            idx === 0
              ? "start"
              : idx === data.length - 1
                ? "end"
                : "middle";
          return (
            <text
              key={idx}
              x={p.x}
              y={height - 10}
              textAnchor={anchor}
              className="ask-ai-chart-axis"
            >
              {truncateLabel(p.datum.label, 12)}
            </text>
          );
        })}
      </g>
      {points.map((p, i) => {
        const active = activeIndex === i;
        const leftBound =
          i === 0 ? padLeft : (points[i - 1].x + p.x) / 2;
        const rightBound =
          i === points.length - 1
            ? width - padRight
            : (p.x + points[i + 1].x) / 2;
        const accessibleText = `${p.datum.label}: ${formatChartValue(p.datum.value, unit)}`;
        return (
          <g
            key={`${p.datum.label}-${i}`}
            className="ask-ai-chart-item"
            tabIndex={0}
            role="graphics-symbol"
            aria-label={accessibleText}
            onMouseEnter={() => onHover(i)}
            onFocus={() => onHover(i)}
            onBlur={() => onHover(null)}
          >
            <title>{accessibleText}</title>
            <rect
              x={leftBound}
              y={padTop}
              width={Math.max(1, rightBound - leftBound)}
              height={plotH + padBottom}
              fill="transparent"
            />
            <circle
              cx={p.x}
              cy={p.y}
              r={active ? 4.5 : 3}
              fill={active ? "var(--panel)" : seriesColor(0)}
              stroke={seriesColor(0)}
              strokeWidth={active ? 2.2 : 1.5}
            />
          </g>
        );
      })}
    </svg>
  );
}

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

function PieChart({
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

export function AskAiChart({ spec }: { spec: ChartSpec }) {
  const [activeIndex, setActiveIndex] = useState<number | null>(null);
  const verticalBar = isVerticalBarChart(spec);
  const showReadoutRow = spec.type === "line" || verticalBar;
  const activeDatum = activeIndex !== null ? spec.data[activeIndex] : undefined;

  return (
    <figure className="ask-ai-chart">
      {spec.title || showReadoutRow ? (
        <figcaption className="ask-ai-chart-head">
          {spec.title ? (
            <span className="ask-ai-chart-title">
              {spec.title}
              {spec.unit ? (
                <span className="ask-ai-chart-unit"> ({spec.unit})</span>
              ) : null}
            </span>
          ) : null}
          {showReadoutRow ? (
            <span className="ask-ai-chart-readout">
              {activeDatum ? (
                <>
                  {truncateLabel(activeDatum.label, 24)}:{" "}
                  <strong>
                    {formatChartValue(activeDatum.value, spec.unit)}
                  </strong>
                </>
              ) : (
                "\u00A0"
              )}
            </span>
          ) : null}
        </figcaption>
      ) : null}
      {spec.type === "bar" ? (
        <BarChart
          spec={spec}
          vertical={verticalBar}
          activeIndex={activeIndex}
          onHover={setActiveIndex}
        />
      ) : null}
      {spec.type === "line" ? (
        <LineChart
          spec={spec}
          activeIndex={activeIndex}
          onHover={setActiveIndex}
        />
      ) : null}
      {spec.type === "pie" ? (
        <PieChart
          spec={spec}
          activeIndex={activeIndex}
          onHover={setActiveIndex}
        />
      ) : null}
    </figure>
  );
}

export function AskAiChartPending() {
  return (
    <div className="ask-ai-chart ask-ai-chart-pending" role="status">
      <span className="ask-ai-chart-pending-bars" aria-hidden="true">
        <span />
        <span />
        <span />
      </span>
      <span>Rendering chart…</span>
    </div>
  );
}

export function AskAiChartUnavailable() {
  return (
    <div className="ask-ai-chart ask-ai-chart-unavailable" role="status">
      Chart unavailable
    </div>
  );
}
