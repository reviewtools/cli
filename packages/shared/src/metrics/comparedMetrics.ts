import type { Metric, MetricLimits } from "./metricReport.ts";

export interface ExceededLimit {
  kind: keyof MetricLimits;
  limit: number;
}

export interface ComparedMetric extends Metric {
  /** Null when the base does not have it. */
  base: number | null;
  exceeded: ExceededLimit[];
}

export type RemovedMetric = Pick<Metric, "group" | "name" | "unit"> & {
  base: number;
};

export interface MetricComparison {
  /** In the order they were measured. */
  metrics: ComparedMetric[];
  /** Those the base had. */
  removed: RemovedMetric[];
}

/** What was created from a report, once compared. */
export interface MetricReportView extends MetricComparison {
  reportId: string;
  /** Where to look at it. */
  url: string;
}
