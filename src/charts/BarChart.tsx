import { formatChartValue, type ChartSpec } from "../ask-ai-chart";
import { Gridlines, seriesColor, truncateLabel } from "./shared";

export function BarChart({
  spec,
  vertical,
  hasNegative,
  activeIndex,
  onHover,
}: {
  spec: ChartSpec;
  vertical: boolean;
  hasNegative: boolean;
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
        <Gridlines
          ticks={ticks}
          x1={padLeft}
          x2={width - padRight}
          yForTick={(tick) => padTop + plotH - (tick / maxVal) * plotH}
        />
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
  const minVal = hasNegative ? Math.min(0, ...data.map((d) => d.value)) : 0;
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
