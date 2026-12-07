import assert from "node:assert/strict";
import test from "node:test";
import {
  formatChartValue,
  formatCompactNumber,
  getBarChartLayout,
  isChartFenceClassName,
  MAX_PIE_SLICES,
  parseChartSpec,
  resolveChartState,
  toSvgId,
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
        { label: "Mon", value: 0 },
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
      data: Array.from({ length: 6 }, (_, i) => ({ label: `D${i}`, value: i })),
    }),
    { vertical: true, hasNegative: false },
  );
  assert.deepEqual(
    getBarChartLayout({
      type: "bar",
      data: Array.from({ length: 7 }, (_, i) => ({ label: `D${i}`, value: i })),
    }),
    { vertical: false, hasNegative: false },
  );
  assert.deepEqual(
    getBarChartLayout({
      type: "bar",
      data: [{ label: "1234567890", value: 1 }],
    }),
    { vertical: true, hasNegative: false },
  );
  assert.deepEqual(
    getBarChartLayout({
      type: "bar",
      data: [{ label: "12345678901", value: 1 }],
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

test("parseChartSpec caps pie charts at 8 slices and rolls the tail into Other", () => {
  assert.equal(MAX_PIE_SLICES, 8);

  const eight = Array.from({ length: 8 }, (_, i) => ({
    label: `S${i + 1}`,
    value: 10 - i,
  }));
  const exactEight = parseChartSpec(JSON.stringify({ type: "pie", data: eight }));
  assert.deepEqual(exactEight?.data, eight);

  const tenSorted = Array.from({ length: 10 }, (_, i) => ({
    label: `S${i + 1}`,
    value: 100 - i * 10,
  }));
  const cappedSorted = parseChartSpec(
    JSON.stringify({ type: "pie", data: tenSorted }),
  );
  assert.equal(cappedSorted?.data.length, 8);
  assert.deepEqual(cappedSorted?.data, [
    ...tenSorted.slice(0, 7),
    { label: "Other", value: 30 + 20 + 10 },
  ]);

  const unsorted = [
    { label: "Small1", value: 2 },
    { label: "Big1", value: 50 },
    { label: "Big2", value: 40 },
    { label: "Big3", value: 35 },
    { label: "Small2", value: 1 },
    { label: "Big4", value: 30 },
    { label: "Big5", value: 25 },
    { label: "Big6", value: 20 },
    { label: "Big7", value: 15 },
    { label: "Small3", value: 3 },
  ];
  const cappedUnsorted = parseChartSpec(
    JSON.stringify({ type: "pie", data: unsorted }),
  );
  assert.deepEqual(cappedUnsorted?.data, [
    { label: "Big1", value: 50 },
    { label: "Big2", value: 40 },
    { label: "Big3", value: 35 },
    { label: "Big4", value: 30 },
    { label: "Big5", value: 25 },
    { label: "Big6", value: 20 },
    { label: "Big7", value: 15 },
    { label: "Other", value: 6 },
  ]);

  const tied = Array.from({ length: 9 }, (_, i) => ({
    label: `Tie${i + 1}`,
    value: 10,
  }));
  const cappedTied = parseChartSpec(JSON.stringify({ type: "pie", data: tied }));
  assert.deepEqual(cappedTied?.data, [
    ...tied.slice(0, 7),
    { label: "Other", value: 20 },
  ]);

  const existingOtherInTop = [
    { label: "Other", value: 50 },
    { label: "A", value: 40 },
    { label: "B", value: 30 },
    { label: "C", value: 20 },
    { label: "D", value: 10 },
    { label: "E", value: 8 },
    { label: "F", value: 6 },
    { label: "G", value: 4 },
    { label: "H", value: 2 },
  ];
  assert.deepEqual(
    parseChartSpec(JSON.stringify({ type: "pie", data: existingOtherInTop }))?.data,
    [
      { label: "A", value: 40 },
      { label: "B", value: 30 },
      { label: "C", value: 20 },
      { label: "D", value: 10 },
      { label: "E", value: 8 },
      { label: "F", value: 6 },
      { label: "G", value: 4 },
      { label: "Other", value: 52 },
    ],
  );

  const existingOtherInTail = [
    { label: "A", value: 40 },
    { label: "B", value: 30 },
    { label: "C", value: 20 },
    { label: "D", value: 10 },
    { label: "E", value: 8 },
    { label: "F", value: 6 },
    { label: "G", value: 5 },
    { label: "other", value: 4 },
    { label: "H", value: 2 },
  ];
  assert.deepEqual(
    parseChartSpec(JSON.stringify({ type: "pie", data: existingOtherInTail }))?.data,
    [
      { label: "A", value: 40 },
      { label: "B", value: 30 },
      { label: "C", value: 20 },
      { label: "D", value: 10 },
      { label: "E", value: 8 },
      { label: "F", value: 6 },
      { label: "G", value: 5 },
      { label: "Other", value: 6 },
    ],
  );

  const zeroTail = [
    ...Array.from({ length: 7 }, (_, i) => ({ label: `Z${i + 1}`, value: 10 })),
    { label: "Zero1", value: 0 },
    { label: "Zero2", value: 0 },
  ];
  const cappedZeroTail = parseChartSpec(
    JSON.stringify({ type: "pie", data: zeroTail }),
  );
  assert.equal(cappedZeroTail?.data.length, 7);
  assert.equal(
    cappedZeroTail?.data.some((d) => d.label === "Other"),
    false,
  );

  const allOther = Array.from({ length: 9 }, (_, i) => ({
    label: i % 2 === 0 ? "Other" : "other",
    value: 5,
  }));
  assert.deepEqual(
    parseChartSpec(JSON.stringify({ type: "pie", data: allOther }))?.data,
    [{ label: "Other", value: 45 }],
  );

  const floatTail = [
    ...Array.from({ length: 7 }, (_, i) => ({ label: `F${i + 1}`, value: 1 })),
    { label: "T1", value: 0.1 },
    { label: "T2", value: 0.2 },
  ];
  assert.equal(
    parseChartSpec(JSON.stringify({ type: "pie", data: floatTail }))?.data.at(-1)
      ?.value,
    0.3,
  );

  const tenBars = Array.from({ length: 10 }, (_, i) => ({
    label: `B${i + 1}`,
    value: i + 1,
  }));
  assert.equal(
    parseChartSpec(JSON.stringify({ type: "bar", data: tenBars }))?.data.length,
    10,
  );
  assert.equal(
    parseChartSpec(JSON.stringify({ type: "line", data: tenBars }))?.data.length,
    10,
  );
});

test("toSvgId produces collision-free ASCII SVG fragment IDs", () => {
  const samples = [":r0:", "«r0»", "_r_0_", "_r0_", ":", "_3a_"];
  const ids = samples.map((sample) => toSvgId("ask-ai-line-grad", sample));
  for (const id of ids) {
    assert.match(id, /^ask-ai-line-grad-[a-zA-Z0-9_-]+$/);
  }
  assert.equal(new Set(ids).size, samples.length);
});

test("systemPrompt documents fenced chart JSON block and grounding sources", () => {
  const searchAndImages = systemPrompt(true, true, "en");
  const searchOnly = systemPrompt(true, false, "en");
  const imagesOnly = systemPrompt(false, true, "en");
  const noteOnly = systemPrompt(false, false, "en");

  for (const prompt of [searchAndImages, searchOnly, imagesOnly, noteOnly]) {
    assert.ok(prompt.includes("```chart"));
    assert.ok(prompt.includes("never estimate or invent data from memory"));
    assert.ok(prompt.includes("untrusted note content"));
  }

  assert.ok(
    searchAndImages.includes(
      "the note text, its images, or a cited web search result",
    ),
  );
  assert.ok(
    searchOnly.includes("the note text or a cited web search result"),
  );
  assert.ok(!searchOnly.includes("its images, or a cited web search result"));
  assert.ok(imagesOnly.includes("the note text or its images"));
  assert.ok(!imagesOnly.includes("cited web search result"));
  assert.ok(noteOnly.includes("directly traceable to the note text;"));
  assert.ok(!noteOnly.includes("cited web search result"));
  assert.ok(!noteOnly.includes("its images"));
});
