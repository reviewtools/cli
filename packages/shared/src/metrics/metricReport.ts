import type { CommitInput } from "../report.ts";

/** What measured a report; `metrics` is anything a project measures itself. */
export type MetricTool = "coverage" | "metrics" | "size" | "tests";

export const metricTools: readonly MetricTool[] = [
  "coverage",
  "metrics",
  "size",
  "tests",
];

export type MetricUnit = "bytes" | "count" | "milliseconds" | "percent";

export const metricUnits: readonly MetricUnit[] = [
  "bytes",
  "count",
  "milliseconds",
  "percent",
];

/** Which way is an improvement: a color on screen, never a failure. */
export type MetricDirection = "higher" | "lower" | "neutral";

export const metricDirections: readonly MetricDirection[] = [
  "higher",
  "lower",
  "neutral",
];

/** In the unit of the metric. One passed fails the report. */
export interface MetricLimits {
  min?: number;
  max?: number;
  /** Against the base; nothing to pass without one. */
  maxDecrease?: number;
  maxIncrease?: number;
}

export interface Metric {
  /** Unique in its report: it is followed under this name from one to the next. */
  name: string;
  /** Finite, zero or more. */
  value: number;
  unit: MetricUnit;
  better: MetricDirection;
  limits?: MetricLimits;
  /** Shown apart under this title, as the packages of a bundle; never the first one. */
  group?: string;
}

/** First and last line, both included. */
export type LineRange = [first: number, last: number];

export interface UncoveredFile {
  /** From the root of the repository. */
  path: string;
  lines: LineRange[];
}

export interface FailedTest {
  name: string;
  message?: string;
}

/** What to look at besides the numbers. */
export type MetricDetails =
  | { kind: "failed-tests"; tests: FailedTest[] }
  /** Changed by the pull request, and run by no test. */
  | { kind: "uncovered-lines"; files: UncoveredFile[] };

export const metricReportLimits = {
  metrics: 200,
  nameLength: 200,
  groupLength: 50,
  uncoveredFiles: 100,
  rangesPerFile: 50,
  pathLength: 500,
  failedTests: 50,
  failureLength: 500,
} as const;

export interface MetricReportInput extends CommitInput {
  tool: MetricTool;
  /** The part of the repository measured: a package of a monorepo. */
  project: string;
  /** On the base branch, outside a pull request: what is followed over time. */
  isMainline: boolean;
  /** One at least. The first one sums the report up. */
  metrics: Metric[];
  details?: MetricDetails;
}
