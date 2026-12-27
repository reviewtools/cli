import type { Metric, MetricLimits } from "@reviewtools/shared";
import { metricReportLimits } from "@reviewtools/shared";
import { replaceHashes } from "./replaceHashes.ts";

export interface MeasuredFile {
  /** From where the command runs, with `/`. */
  path: string;
  size: number;
}

interface BuildSizeMetricsParams {
  files: readonly MeasuredFile[];
  totalName: string;
  isTotalOnly: boolean;
  /** On the total. */
  limits: MetricLimits;
}

const otherFilesName = "Other files";
const maxFiles = metricReportLimits.metrics - 1;

const toMetric = (name: string, value: number): Metric => ({
  name,
  value,
  unit: "bytes",
  better: "lower",
});

const sum = (sizes: readonly number[]): number =>
  sizes.reduce((total, size) => total + size, 0);

/** The end of a path says more than its start. */
const cutPath = (path: string): string =>
  path.length > metricReportLimits.nameLength
    ? `…${path.slice(1 - metricReportLimits.nameLength)}`
    : path;

/** The total, then the files by size. */
export const buildSizeMetrics = ({
  files,
  totalName,
  isTotalOnly,
  limits,
}: BuildSizeMetricsParams): Metric[] => {
  const total = {
    ...toMetric(totalName, sum(files.map(({ size }) => size))),
    limits,
  };
  if (isTotalOnly) return [total];

  const sizes = new Map<string, number>();
  for (const { path, size } of files) {
    const cut = cutPath(replaceHashes(path));
    // A name is given once in a report.
    const name = cut === totalName || cut === otherFilesName ? `./${cut}` : cut;
    sizes.set(name, (sizes.get(name) ?? 0) + size);
  }
  const metrics = [...sizes]
    .map(([name, size]) => toMetric(name, size))
    .toSorted((a, b) => b.value - a.value || (a.name < b.name ? -1 : 1));
  if (metrics.length <= maxFiles) return [total, ...metrics];
  const kept = metrics.slice(0, maxFiles - 1);
  const others = metrics.slice(maxFiles - 1).map(({ value }) => value);
  return [total, ...kept, toMetric(otherFilesName, sum(others))];
};
