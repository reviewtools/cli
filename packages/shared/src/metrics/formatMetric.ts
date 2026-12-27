import type { MetricUnit } from "./metricReport.ts";

const formatNumber = (value: number, maximumFractionDigits: number): string =>
  value.toLocaleString("en-US", { maximumFractionDigits });

const byteUnits = [
  ["TB", 1e12],
  ["GB", 1e9],
  ["MB", 1e6],
  ["kB", 1e3],
] as const;

const formatBytes = (value: number): string => {
  const [unit, size] = byteUnits.find(([, bytes]) => value >= bytes) ?? [
    "B",
    1,
  ];
  const amount = value / size;
  return `${formatNumber(amount, amount < 100 ? 2 : 1)} ${unit}`;
};

const formatDuration = (value: number): string => {
  if (value < 1000) return `${formatNumber(value, 0)} ms`;
  if (value < 60_000) return `${formatNumber(value / 1000, 1)} s`;
  const seconds = Math.round(value / 1000);
  return `${formatNumber(Math.floor(seconds / 60), 0)} min ${seconds % 60} s`;
};

const formatters: Record<MetricUnit, (value: number) => string> = {
  bytes: formatBytes,
  count: (value) => formatNumber(value, 2),
  milliseconds: formatDuration,
  percent: (value) => `${formatNumber(value, 2)}%`,
};

/** In English, as `12.5 kB`, `84.2%` or `1 min 20 s`. */
export const formatMetricValue = (value: number, unit: MetricUnit): string =>
  formatters[unit](value);

/** As `+1.2 kB`; "no change" when what is shown would be the same. */
export const formatMetricChange = (
  change: number,
  unit: MetricUnit,
): string => {
  const amount = formatMetricValue(Math.abs(change), unit);
  if (amount === formatMetricValue(0, unit)) return "no change";
  return `${change > 0 ? "+" : "-"}${amount}`;
};
