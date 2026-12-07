import { useId } from "react";
import { formatChartValue, toSvgId, type ChartSpec } from "../ask-ai-chart";
import { Gridlines, seriesColor, truncateLabel } from "./shared";

export function LineChart({
  spec,
  activeIndex,
  onHover,
}: {
  spec: ChartSpec;
  activeIndex: number | null;
  onHover: (index: number | null) => void;
}) {
  const gradId = toSvgId("ask-ai-line-grad", useId());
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
  const yForValue = (value: number) =>
    padTop + plotH - ((value - minVal) / span) * plotH;

  const points = data.map((datum, i) => {
    const x =
      data.length === 1
        ? padLeft + plotW / 2
        : padLeft + (i / (data.length - 1)) * plotW;
    const y = yForValue(datum.value);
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
      <Gridlines
        ticks={yTicks}
        x1={padLeft}
        x2={width - padRight}
        yForTick={yForValue}
      />
      <g aria-hidden="true">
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
