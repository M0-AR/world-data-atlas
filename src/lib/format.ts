import type { Indicator, Point } from "./data";

const fullFormatters = new Map<string, Intl.NumberFormat>();
const compactFormatters = new Map<string, Intl.NumberFormat>();
const currencyFormatters = new Map<string, Intl.NumberFormat>();
const compactCurrencyFormatters = new Map<string, Intl.NumberFormat>();

function fullFormatter(decimals: number) {
  const key = String(decimals);
  if (!fullFormatters.has(key)) {
    fullFormatters.set(
      key,
      new Intl.NumberFormat("en-US", {
        maximumFractionDigits: decimals,
        minimumFractionDigits: decimals
      })
    );
  }
  return fullFormatters.get(key)!;
}

function compactFormatter(decimals: number) {
  const key = String(decimals);
  if (!compactFormatters.has(key)) {
    compactFormatters.set(
      key,
      new Intl.NumberFormat("en-US", {
        notation: "compact",
        maximumFractionDigits: Math.max(Math.min(decimals, 1), 1)
      })
    );
  }
  return compactFormatters.get(key)!;
}

function currencyFormatter(decimals: number) {
  const key = String(decimals);
  if (!currencyFormatters.has(key)) {
    currencyFormatters.set(
      key,
      new Intl.NumberFormat("en-US", {
        style: "currency",
        currency: "USD",
        maximumFractionDigits: decimals,
        minimumFractionDigits: decimals
      })
    );
  }
  return currencyFormatters.get(key)!;
}

function compactCurrencyFormatter(decimals: number) {
  const key = String(decimals);
  if (!compactCurrencyFormatters.has(key)) {
    compactCurrencyFormatters.set(
      key,
      new Intl.NumberFormat("en-US", {
        style: "currency",
        currency: "USD",
        notation: "compact",
        maximumFractionDigits: Math.min(decimals, 1)
      })
    );
  }
  return compactCurrencyFormatters.get(key)!;
}

export function isNumber(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value);
}

export function formatNumber(value: number | null | undefined, decimals = 0, compact = false) {
  if (!isNumber(value)) return "—";
  return compact ? compactFormatter(decimals).format(value) : fullFormatter(decimals).format(value);
}

export function formatCurrency(value: number | null | undefined, decimals = 0, compact = false) {
  if (!isNumber(value)) return "—";
  return compact ? compactCurrencyFormatter(decimals).format(value) : currencyFormatter(decimals).format(value);
}

export function formatPercent(value: number | null | undefined, decimals = 1) {
  if (!isNumber(value)) return "—";
  return `${fullFormatter(decimals).format(value)}%`;
}

export function formatYear(value: number | null | undefined) {
  return isNumber(value) ? String(value) : "—";
}

export function formatDate(value: string | null | undefined) {
  if (!value) return "—";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleDateString("en-US", { year: "numeric", month: "long", day: "numeric" });
}

export function unitSuffix(indicator: Indicator) {
  const unit = indicator.unit;
  if (unit === "current US$") return "";
  if (unit === "people") return "people";
  if (unit === "kt") return "kt";
  if (unit === "metric tons per person") return "t/person";
  if (unit === "people per sq. km") return "people/km²";
  if (unit === "hectares per person") return "ha/person";
  if (unit === "µg/m³") return "µg/m³";
  if (unit === "per 1,000 people") return "per 1,000";
  if (unit === "per 1,000 live births") return "per 1,000 live births";
  if (unit === "per 100,000 people") return "per 100,000";
  if (unit === "per 100,000 live births") return "per 100,000 live births";
  if (unit === "per 100 people") return "per 100";
  if (unit === "births per woman") return "births/woman";
  if (unit === "years") return "years";
  if (unit.startsWith("%")) return "%";
  return unit;
}

export function formatValue(indicator: Indicator, value: number | null | undefined, options: { compact?: boolean; withUnit?: boolean } = {}) {
  if (!isNumber(value)) return "—";
  const compact = options.compact ?? false;
  if (indicator.unit === "current US$") {
    return formatCurrency(value, indicator.decimals, compact);
  }
  const number = formatNumber(value, indicator.decimals, compact);
  const suffix = unitSuffix(indicator);
  if (indicator.unit.startsWith("%")) {
    return `${number}%`;
  }
  if (options.withUnit && suffix) {
    return `${number} ${suffix}`;
  }
  return number;
}

export function formatPoint(indicator: Indicator, point: Point | null | undefined, options: { compact?: boolean; withUnit?: boolean } = {}) {
  if (!point) return "—";
  return formatValue(indicator, point[1], options);
}

export function formatDifference(indicator: Indicator, a: Point | null, b: Point | null) {
  if (!a || !b) return "—";
  const difference = b[1] - a[1];
  const formatted = formatValue(indicator, Math.abs(difference), { compact: true });
  if (difference === 0) return "No difference";
  return `${difference > 0 ? "+" : "−"}${formatted}`;
}
