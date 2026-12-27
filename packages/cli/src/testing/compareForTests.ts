import type {
  ComparedMetric,
  ExceededLimit,
  Metric,
  MetricComparison,
} from "@reviewtools/shared";

interface CompareForTestsParams {
  base: readonly Metric[];
  head: readonly Metric[];
}

/** Stands for the server: a value, its base, and the plainest of the limits. */
export const compareForTests = ({
  base,
  head,
}: CompareForTestsParams): MetricComparison => ({
  metrics: head.map((metric): ComparedMetric => {
    const max = metric.limits?.max;
    const exceeded: ExceededLimit[] =
      max !== undefined && metric.value > max
        ? [{ kind: "max", limit: max }]
        : [];
    return {
      ...metric,
      base: base.find(({ name }) => name === metric.name)?.value ?? null,
      exceeded,
    };
  }),
  removed: [],
});
