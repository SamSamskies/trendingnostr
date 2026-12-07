import { memo, useState } from "react";
import {
  formatChartValue,
  getBarChartLayout,
  type ChartSpec,
} from "./ask-ai-chart";
import { BarChart } from "./charts/BarChart";
import { LineChart } from "./charts/LineChart";
import { PieChart } from "./charts/PieChart";
import { truncateLabel } from "./charts/shared";
import "./AskAiChart.css";

export const AskAiChart = memo(function AskAiChart({
  spec,
}: {
  spec: ChartSpec;
}) {
  const [activeIndex, setActiveIndex] = useState<number | null>(null);
  const barLayout = getBarChartLayout(spec);
  const showReadoutRow = spec.type === "line" || barLayout.vertical;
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
          vertical={barLayout.vertical}
          hasNegative={barLayout.hasNegative}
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
});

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
