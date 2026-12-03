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
const MAX_LABEL_CHARS = 60;
const MAX_TITLE_CHARS = 120;
const MAX_UNIT_CHARS = 24;

function cleanText(value: unknown, maxLen: number): string | undefined {
  if (typeof value !== "string") return undefined;
  const trimmed = value.replace(/\s+/g, " ").trim();
  if (!trimmed) return undefined;
  return trimmed.length > maxLen ? `${trimmed.slice(0, maxLen - 1)}…` : trimmed;
}

export function parseChartSpec(raw: string): ChartSpec | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;

  let parsed: unknown;
  try {
    parsed = JSON.parse(trimmed);
  } catch {
    return null;
  }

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
    if (!item || typeof item !== "object" || Array.isArray(item)) return null;
    const entry = item as Record<string, unknown>;
    const label = cleanText(entry.label, MAX_LABEL_CHARS);
    const value = entry.value;
    if (!label || typeof value !== "number" || !Number.isFinite(value)) {
      return null;
    }
    data.push({ label, value });
  }

  if (data.length === 0) return null;

  if (type === "pie") {
    let total = 0;
    for (const point of data) {
      if (point.value < 0) return null;
      total += point.value;
    }
    if (total <= 0) return null;
  }

  const title = cleanText(record.title, MAX_TITLE_CHARS);
  const unit = cleanText(record.unit, MAX_UNIT_CHARS);

  return {
    type: type as ChartType,
    ...(title ? { title } : {}),
    ...(unit ? { unit } : {}),
    data,
  };
}

const PREFIX_UNITS = new Set(["$", "€", "£", "¥", "₿"]);
const TIGHT_SUFFIX_UNITS = new Set(["%", "°", "°C", "°F"]);

export function formatCompactNumber(value: number): string {
  const abs = Math.abs(value);
  if (abs >= 1_000_000_000) {
    return `${trimTrailingZero((value / 1_000_000_000).toFixed(1))}B`;
  }
  if (abs >= 1_000_000) {
    return `${trimTrailingZero((value / 1_000_000).toFixed(1))}M`;
  }
  if (abs >= 10_000) {
    return `${trimTrailingZero((value / 1_000).toFixed(1))}K`;
  }
  if (Number.isInteger(value)) {
    return value.toLocaleString("en-US");
  }
  return Number(value.toFixed(2)).toLocaleString("en-US", {
    maximumFractionDigits: 2,
  });
}

function trimTrailingZero(text: string): string {
  return text.endsWith(".0") ? text.slice(0, -2) : text;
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
