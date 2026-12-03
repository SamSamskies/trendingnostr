import assert from "node:assert/strict";
import test from "node:test";
import {
  formatChartValue,
  formatCompactNumber,
  getBarChartLayout,
  isChartFenceClassName,
  isVerticalBarChart,
  parseChartSpec,
  resolveChartState,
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
    parseChartSpec(JSON.stringify({ type: "bar", data: [{ label: "a", value: "nope" }] })),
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

test("parseChartSpec skips invalid datapoints and keeps valid ones", () => {
  const spec = parseChartSpec(
    JSON.stringify({
      type: "bar",
      data: [
        { label: "Alice", value: 1200 },
        null,
        { label: "", value: 5 },
        { label: "Bob", value: "850" },
        { label: "Carol", value: 400 },
        "junk",
        { label: "Dan", value: Number.NaN },
      ],
    }),
  );
  assert.deepEqual(spec, {
    type: "bar",
    data: [
      { label: "Alice", value: 1200 },
      { label: "Bob", value: 850 },
      { label: "Carol", value: 400 },
    ],
  });
});

test("parseChartSpec tolerates trailing prose and numeric string values", () => {
  const body = `${JSON.stringify({
    type: "line",
    data: [
      { label: "Jan", value: "12.5" },
      { label: "Feb", value: 8 },
    ],
  })}\n\nSee above for the trend.`;
  assert.deepEqual(parseChartSpec(body), {
    type: "line",
    data: [
      { label: "Jan", value: 12.5 },
      { label: "Feb", value: 8 },
    ],
  });

  assert.deepEqual(
    parseChartSpec(
      JSON.stringify({ type: "bar", data: [{ label: "a", value: "10" }] }),
    ),
    { type: "bar", data: [{ label: "a", value: 10 }] },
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

  const withTrailingBad = [
    ...Array.from({ length: 24 }, (_, i) => ({ label: `P${i}`, value: i + 1 })),
    { label: "", value: "bad" },
  ];
  const capped = parseChartSpec(
    JSON.stringify({ type: "bar", data: withTrailingBad }),
  );
  assert.equal(capped?.data.length, 24);
});

test("formatCompactNumber promotes units on rounding boundaries", () => {
  assert.equal(formatCompactNumber(0), "0");
  assert.equal(formatCompactNumber(-0), "0");
  assert.equal(formatCompactNumber(9_999), "9,999");
  assert.equal(formatCompactNumber(10_000), "10K");
  assert.equal(formatCompactNumber(999_949), "999.9K");
  assert.equal(formatCompactNumber(999_950), "1M");
  assert.equal(formatCompactNumber(999_999), "1M");
  assert.equal(formatCompactNumber(-999_999), "-1M");
  assert.equal(formatCompactNumber(999_999_999), "1B");
  assert.equal(formatCompactNumber(-999_999_999), "-1B");
  assert.equal(formatCompactNumber(999_999_999_999), "1T");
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

test("getBarChartLayout reports orientation and negative values together", () => {
  assert.deepEqual(
    getBarChartLayout({
      type: "bar",
      data: [
        { label: "Mon", value: 10 },
        { label: "Tue", value: 20 },
      ],
    }),
    { vertical: true, hasNegative: false },
  );
  assert.deepEqual(
    getBarChartLayout({
      type: "bar",
      data: [
        { label: "A", value: -5 },
        { label: "B", value: 10 },
      ],
    }),
    { vertical: false, hasNegative: true },
  );
  assert.deepEqual(
    getBarChartLayout({
      type: "bar",
      data: [{ label: "Longer than ten", value: 1 }],
    }),
    { vertical: false, hasNegative: false },
  );
  assert.deepEqual(
    getBarChartLayout({
      type: "line",
      data: [{ label: "Mon", value: -1 }],
    }),
    { vertical: false, hasNegative: false },
  );
});

test("isVerticalBarChart switches between vertical and horizontal layouts", () => {
  assert.equal(
    isVerticalBarChart({
      type: "bar",
      data: [
        { label: "Mon", value: 10 },
        { label: "Tue", value: 20 },
      ],
    }),
    true,
  );
  assert.equal(
    isVerticalBarChart({
      type: "bar",
      data: [{ label: "A", value: -5 }],
    }),
    false,
  );
  assert.equal(
    isVerticalBarChart({
      type: "bar",
      data: Array.from({ length: 7 }, (_, i) => ({ label: `D${i}`, value: i })),
    }),
    false,
  );
  assert.equal(
    isVerticalBarChart({
      type: "bar",
      data: [{ label: "Longer than ten", value: 1 }],
    }),
    false,
  );
  assert.equal(
    isVerticalBarChart({
      type: "line",
      data: [{ label: "Mon", value: 1 }],
    }),
    false,
  );
});

test("isChartFenceClassName and resolveChartState handle fence and fallback states", () => {
  assert.equal(isChartFenceClassName("language-chart"), true);
  assert.equal(isChartFenceClassName("language-Chart"), true);
  assert.equal(isChartFenceClassName("hljs language-chart"), true);
  assert.equal(isChartFenceClassName("language-json"), false);
  assert.equal(isChartFenceClassName(undefined), false);

  const validJson = JSON.stringify({
    type: "bar",
    data: [{ label: "A", value: 1 }],
  });
  assert.equal(resolveChartState(validJson, true).kind, "chart");
  assert.equal(resolveChartState(validJson, false).kind, "chart");
  assert.deepEqual(resolveChartState('{"type":"bar","data":[', true), {
    kind: "pending",
  });
  assert.deepEqual(resolveChartState('{"type":"bar","data":[', false), {
    kind: "unavailable",
  });
});

test("systemPrompt documents fenced chart JSON block", () => {
  const prompt = systemPrompt(true, false, "en");
  assert.ok(prompt.includes("```chart"));
});
