import type {
  ComparedMetric,
  ExceededLimit,
  MetricComparison,
  MetricLimits,
} from "@reviewtools/shared";
import { formatMetricChange, formatMetricValue } from "@reviewtools/shared";
import { limitLines } from "./limitLines.ts";

const limitWords: Record<keyof MetricLimits, string> = {
  min: "under the limit of",
  max: "over the limit of",
  maxDecrease: "a decrease over the limit of",
  maxIncrease: "an increase over the limit of",
};

const describeChange = ({
  value,
  base,
  unit,
}: ComparedMetric): string | undefined => {
  if (base === null) return undefined;
  const change = formatMetricChange(value - base, unit);
  return change === "no change" ? undefined : change;
};

/** Its value, its change and the limits it passes. */
export const describeMetric = (metric: ComparedMetric): string => {
  const { name, value, unit, exceeded } = metric;
  const change = describeChange(metric);
  const describeLimit = ({ kind, limit }: ExceededLimit): string =>
    `, ${limitWords[kind]} ${formatMetricValue(limit, unit)}`;
  return [
    `${name}: ${formatMetricValue(value, unit)}`,
    ...(change === undefined ? [] : [` (${change})`]),
    ...exceeded.map(describeLimit),
  ].join("");
};

/** The first metric, then those that moved or passed a limit. */
export const describeMetricReport = ({ metrics }: MetricComparison): string[] =>
  limitLines(
    metrics
      .filter(
        (metric, index) =>
          index === 0 ||
          metric.exceeded.length > 0 ||
          describeChange(metric) !== undefined,
      )
      .map(describeMetric),
  );
