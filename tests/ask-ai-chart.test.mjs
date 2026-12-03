import assert from "node:assert/strict";
import test from "node:test";
import {
  formatChartValue,
  formatCompactNumber,
  parseChartSpec,
} from "../src/ask-ai-chart.ts";
import { systemPrompt } from "../src/ask-ai-context.ts";

test("parseChartSpec parses valid bar, line, and pie specs", () => {
  const bar = parseChartSpec(
    JSON.stringify({
      type: "bar",
      title: "Engagement",
      unit: "sats",
      data: [
        { label: "Alice", value: 1200 },
        { label: "Bob", value: 850 },
      ],
    }),
  );
  assert.deepEqual(bar, {
    type: "bar",
    title: "Engagement",
    unit: "sats",
    data: [
      { label: "Alice", value: 1200 },
      { label: "Bob", value: 850 },
    ],
  });

  const line = parseChartSpec(
    JSON.stringify({
      type: "line",
      data: [
        { label: "Jan", value: -5 },
        { label: "Feb", value: 12.5 },
      ],
    }),
  );
  assert.deepEqual(line, {
    type: "line",
    data: [
      { label: "Jan", value: -5 },
      { label: "Feb", value: 12.5 },
    ],
  });

  const pie = parseChartSpec(
    JSON.stringify({
      type: "pie",
      title: "Share",
      unit: "%",
      data: [
        { label: "Yes", value: 60 },
        { label: "No", value: 40 },
      ],
    }),
  );
  assert.equal(pie?.type, "pie");
  assert.equal(pie?.data.length, 2);
});

test("parseChartSpec rejects malformed or unsafe specs", () => {
  assert.equal(parseChartSpec(""), null);
  assert.equal(parseChartSpec('{"type":"bar","data":['), null);
  assert.equal(parseChartSpec("[]"), null);
  assert.equal(
    parseChartSpec(JSON.stringify({ type: "scatter", data: [{ label: "a", value: 1 }] })),
    null,
  );
  assert.equal(parseChartSpec(JSON.stringify({ type: "bar", data: [] })), null);
  assert.equal(
    parseChartSpec(JSON.stringify({ type: "bar", data: [{ label: "", value: 1 }] })),
    null,
  );
  assert.equal(
    parseChartSpec(JSON.stringify({ type: "bar", data: [{ label: "a", value: "10" }] })),
    null,
  );
  assert.equal(
    parseChartSpec(
      JSON.stringify({
        type: "pie",
        data: [
          { label: "A", value: 10 },
          { label: "B", value: -2 },
        ],
      }),
    ),
    null,
  );
  assert.equal(
    parseChartSpec(JSON.stringify({ type: "pie", data: [{ label: "A", value: 0 }] })),
    null,
  );
});

test("parseChartSpec caps data points at 24 and normalizes whitespace", () => {
  const many = Array.from({ length: 30 }, (_, i) => ({
    label: `  Item   ${i + 1} `,
    value: i + 1,
  }));
  const spec = parseChartSpec(
    JSON.stringify({ type: "bar", title: "  Top\nItems  ", data: many }),
  );
  assert.equal(spec?.data.length, 24);
  assert.equal(spec?.title, "Top Items");
  assert.equal(spec?.data[0].label, "Item 1");
});

test("formatCompactNumber and formatChartValue format numbers and units", () => {
  assert.equal(formatCompactNumber(950), "950");
  assert.equal(formatCompactNumber(12_500), "12.5K");
  assert.equal(formatCompactNumber(2_000_000), "2M");
  assert.equal(formatCompactNumber(1_400_000_000), "1.4B");

  assert.equal(formatChartValue(42, "%"), "42%");
  assert.equal(formatChartValue(1200, "$"), "$1,200");
  assert.equal(formatChartValue(-50, "$"), "-$50");
  assert.equal(formatChartValue(21_000, "sats"), "21K sats");
  assert.equal(formatChartValue(3.14159), "3.14");
});

test("systemPrompt documents proactive fenced chart JSON usage", () => {
  const prompt = systemPrompt(true, false, "en");
  assert.ok(prompt.includes("```chart"));
  assert.ok(prompt.includes("proactively include"));
  assert.ok(prompt.includes("never invent data"));
});
