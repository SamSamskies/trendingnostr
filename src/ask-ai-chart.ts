export type ChartType = "bar" | "line" | "pie";

export type ChartDatum = {
  label: string;
  value: number;
};

export type ChartSpec = {
  type: ChartType;
  title?: string;
  unit?: string;
  data: ChartDatum[];
};

const VALID_TYPES = new Set<ChartType>(["bar", "line", "pie"]);
const MAX_POINTS = 24;
export const MAX_PIE_SLICES = 8;
const MAX_LABEL_CHARS = 60;
const MAX_TITLE_CHARS = 120;
const MAX_UNIT_CHARS = 24;

function cleanText(value: unknown, maxLen: number): string | undefined {
  if (typeof value !== "string") return undefined;
  const trimmed = value.replace(/\s+/g, " ").trim();
  if (!trimmed) return undefined;
  return trimmed.length > maxLen ? `${trimmed.slice(0, maxLen - 1)}…` : trimmed;
}

/** First complete `{…}` / `[…]` in `text`, ignoring trailing prose. */
function extractLeadingJson(text: string): string | null {
  const start = text.search(/[\[{]/);
  if (start < 0) return null;

  let depth = 0;
  let inString = false;
  let escape = false;
  for (let i = start; i < text.length; i += 1) {
    const ch = text[i];
    if (inString) {
      if (escape) {
        escape = false;
        continue;
      }
      if (ch === "\\") {
        escape = true;
        continue;
      }
      if (ch === '"') inString = false;
      continue;
    }
    if (ch === '"') {
      inString = true;
      continue;
    }
    if (ch === "{" || ch === "[") {
      depth += 1;
      continue;
    }
    if (ch === "}" || ch === "]") {
      depth -= 1;
      if (depth === 0) return text.slice(start, i + 1);
    }
  }
  return null;
}

function parseJsonLenient(raw: string): unknown | null {
  try {
    return JSON.parse(raw);
  } catch {
    const leading = extractLeadingJson(raw);
    if (!leading) return null;
    try {
      return JSON.parse(leading);
    } catch {
      return null;
    }
  }
}

function coerceFiniteNumber(value: unknown): number | null {
  if (typeof value === "number") {
    return Number.isFinite(value) ? value : null;
  }
  if (typeof value === "string") {
    const trimmed = value.trim();
    if (!trimmed) return null;
    const n = Number(trimmed);
    return Number.isFinite(n) ? n : null;
  }
  return null;
}

function capPieSlices(data: ChartDatum[]): ChartDatum[] {
  if (data.length <= MAX_PIE_SLICES) return data;

  const named: Array<{ index: number; datum: ChartDatum }> = [];
  let existingOther = 0;
  for (let i = 0; i < data.length; i += 1) {
    const datum = data[i];
    if (datum.label.toLowerCase() === "other") {
      existingOther += datum.value;
    } else {
      named.push({ index: i, datum });
    }
  }

  const ranked = [...named].sort(
    (a, b) => b.datum.value - a.datum.value || a.index - b.index,
  );
  const keptIndices = new Set(
    ranked.slice(0, MAX_PIE_SLICES - 1).map((item) => item.index),
  );

  const result: ChartDatum[] = [];
  let otherTotal = existingOther;
  for (const item of named) {
    if (keptIndices.has(item.index)) {
      result.push(item.datum);
    } else {
      otherTotal += item.datum.value;
    }
  }

  if (otherTotal > 0 || result.length === 0) {
    result.push({ label: "Other", value: Number(otherTotal.toPrecision(12)) });
  }
  return result;
}

export function parseChartSpec(raw: string): ChartSpec | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;

  const parsed = parseJsonLenient(trimmed);
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
    return null;
  }

  const record = parsed as Record<string, unknown>;
  const type = record.type;
  if (typeof type !== "string" || !VALID_TYPES.has(type as ChartType)) {
    return null;
  }

  if (!Array.isArray(record.data) || record.data.length === 0) {
    return null;
  }

  const data: ChartDatum[] = [];
  for (const item of record.data.slice(0, MAX_POINTS)) {
    if (!item || typeof item !== "object" || Array.isArray(item)) continue;
    const entry = item as Record<string, unknown>;
    const label = cleanText(entry.label, MAX_LABEL_CHARS);
    const value = coerceFiniteNumber(entry.value);
    if (!label || value === null) {
      continue;
    }
    data.push({ label, value });
  }

  if (data.length === 0) return null;

  let finalData = data;
  if (type === "pie") {
    let total = 0;
    for (const point of data) {
      if (point.value < 0) return null;
      total += point.value;
    }
    if (total <= 0) return null;
    finalData = capPieSlices(data);
  }

  const title = cleanText(record.title, MAX_TITLE_CHARS);
  const unit = cleanText(record.unit, MAX_UNIT_CHARS);

  return {
    type: type as ChartType,
    ...(title ? { title } : {}),
    ...(unit ? { unit } : {}),
    data: finalData,
  };
}

const PREFIX_UNITS = new Set(["$", "€", "£", "¥", "₿"]);
const TIGHT_SUFFIX_UNITS = new Set(["%", "°", "°C", "°F"]);
const COMPACT_TIERS = [
  { divisor: 1_000, suffix: "K" },
  { divisor: 1_000_000, suffix: "M" },
  { divisor: 1_000_000_000, suffix: "B" },
  { divisor: 1_000_000_000_000, suffix: "T" },
] as const;

export type BarChartLayout = {
  vertical: boolean;
  hasNegative: boolean;
};

export function getBarChartLayout(spec: ChartSpec): BarChartLayout {
  if (spec.type !== "bar") {
    return { vertical: false, hasNegative: false };
  }
  let hasNegative = false;
  let longestLabel = 0;
  for (const d of spec.data) {
    if (d.value < 0) hasNegative = true;
    if (d.label.length > longestLabel) longestLabel = d.label.length;
  }
  return {
    vertical: !hasNegative && spec.data.length <= 6 && longestLabel <= 10,
    hasNegative,
  };
}

export function formatCompactNumber(value: number): string {
  if (value === 0) return "0";
  const sign = value < 0 ? "-" : "";
  const abs = Math.abs(value);

  if (abs >= 10_000) {
    let tierIndex = 0;
    for (let i = COMPACT_TIERS.length - 1; i >= 0; i -= 1) {
      if (abs >= COMPACT_TIERS[i].divisor) {
        tierIndex = i;
        break;
      }
    }
    let scaled = Math.round((abs / COMPACT_TIERS[tierIndex].divisor) * 10) / 10;
    if (scaled >= 1000 && tierIndex < COMPACT_TIERS.length - 1) {
      tierIndex += 1;
      scaled = Math.round((abs / COMPACT_TIERS[tierIndex].divisor) * 10) / 10;
    }
    return `${sign}${trimTrailingZero(scaled.toFixed(1))}${COMPACT_TIERS[tierIndex].suffix}`;
  }

  if (Number.isInteger(value)) {
    return value.toLocaleString("en-US");
  }
  const rounded = Number(value.toFixed(2));
  if (rounded === 0) return "0";
  return rounded.toLocaleString("en-US", {
    maximumFractionDigits: 2,
  });
}

function trimTrailingZero(text: string): string {
  return text.endsWith(".0") ? text.slice(0, -2) : text;
}

export type ChartRenderState =
  | { kind: "chart"; spec: ChartSpec }
  | { kind: "pending" }
  | { kind: "unavailable" };

export function isChartFenceClassName(className: string | undefined): boolean {
  return Boolean(className && /\blanguage-chart\b/i.test(className));
}

export function resolveChartState(
  raw: string,
  pending: boolean,
): ChartRenderState {
  const spec = parseChartSpec(raw);
  if (spec) return { kind: "chart", spec };
  return pending ? { kind: "pending" } : { kind: "unavailable" };
}

export function toSvgId(prefix: string, rawId: string): string {
  const safe = rawId.replace(
    /[^a-zA-Z0-9-]/g,
    (ch) => `_${ch.codePointAt(0)?.toString(16) ?? ""}_`,
  );
  return `${prefix}-${safe}`;
}

export function formatChartValue(value: number, unit?: string): string {
  const formatted = formatCompactNumber(value);
  if (!unit) return formatted;
  if (PREFIX_UNITS.has(unit)) {
    return value < 0 ? `-${unit}${formatCompactNumber(Math.abs(value))}` : `${unit}${formatted}`;
  }
  if (TIGHT_SUFFIX_UNITS.has(unit)) {
    return `${formatted}${unit}`;
  }
  return `${formatted} ${unit}`;
}
