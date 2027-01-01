import type { CommitInput } from "../report.ts";

/** What measured a report; `metrics` is anything a project measures itself. */
export type MetricTool =
  | "api"
  | "coverage"
  | "dependencies"
  | "metrics"
  | "size"
  | "tests";

export const metricTools: readonly MetricTool[] = [
  "api",
  "coverage",
  "dependencies",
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

/** In the unit of the metric. */
export interface MetricLimits {
  /** One of these two passed fails the report. */
  min?: number;
  max?: number;
  /**
   * Against the base; nothing to pass without one. Past it, a pull request waits
   * for someone to accept the change.
   */
  maxDecrease?: number;
  maxIncrease?: number;
}

/** What a percentage is made of. */
export interface MetricRatio {
  part: number;
  whole: number;
}

export interface Metric {
  /** Unique in its report: it is followed under this name from one to the next. */
  name: string;
  /** Finite, zero or more. */
  value: number;
  unit: MetricUnit;
  better: MetricDirection;
  /** Of a percentage only. */
  ratio?: MetricRatio;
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

/** A file and its lines, as the tests ran them. */
export interface CoveredFile {
  /** From the root of the repository. Unique in its report. */
  path: string;
  covered: number;
  /** Those that can be run: one at least. */
  total: number;
  /** Run by no test; the first ones when there are too many. */
  uncovered: LineRange[];
  /** By the pull request or the branch. */
  isChanged?: true;
}

export interface CoverageFiles {
  files: CoveredFile[];
  /** How many more were measured, and are not listed. */
  omitted: number;
}

export interface FailedTest {
  name: string;
  message?: string;
}

export interface PackageVersion {
  name: string;
  version: string;
  /** Asked for by a package.json of the repository, not by another package. */
  isDirect: boolean;
  /** Direct, and only among `devDependencies`. Absent when it is not known. */
  isDev?: boolean;
}

export interface AddedPackage extends PackageVersion {
  /** Installed, in bytes. Absent when it is not in node_modules. */
  bytes?: number;
  license?: string;
}

export interface ChangedPackage {
  name: string;
  from: string;
  to: string;
  isDirect: boolean;
  /** As that of a `PackageVersion`, once changed. */
  isDev?: boolean;
}

export type Severity = "critical" | "high" | "low" | "moderate";

export interface Vulnerability {
  name: string;
  version: string;
  severity: Severity;
  title: string;
  /** Of the advisory, https. */
  url?: string;
}

/** In several versions at once. */
export interface DuplicatedPackage {
  name: string;
  /** Two at least, the most recent first. */
  versions: string[];
}

/** What to look at in a whole lockfile, whatever changed. */
export interface LockedPackages {
  duplicated: DuplicatedPackage[];
  /** The worst first. Absent without an audit: none known is an empty list. */
  vulnerabilities?: Vulnerability[];
  /** How many more there are, past the limits of a report. */
  omitted: number;
}

/** What a pull request does to the packages of a lockfile. */
export interface DependencyChanges {
  kind: "dependencies";
  added: AddedPackage[];
  removed: PackageVersion[];
  changed: ChangedPackage[];
  /** In several versions now, and not on the base. */
  duplicated: DuplicatedPackage[];
  /** Of what was added or changed; empty without an audit. */
  vulnerabilities: Vulnerability[];
  /** How many more there are, past the limits of a report. */
  omitted: number;
}

export interface ApiExport {
  /** Unique in its report. */
  name: string;
  /** Its declaration, on one line or several. */
  signature: string;
}

export interface ChangedExport {
  name: string;
  before: string;
  after: string;
}

/** What a pull request does to what a library exports. */
export interface ApiChanges {
  kind: "api-changes";
  added: ApiExport[];
  removed: ApiExport[];
  /** What may break who uses them. */
  changed: ChangedExport[];
  /** What only gained something optional. Absent of an older report. */
  compatible?: ChangedExport[];
}

/** What to look at besides the numbers. */
export type MetricDetails =
  /** Only in what the server answers. */
  | ApiChanges
  | DependencyChanges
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
  coveredFiles: 2000,
  uncoveredRanges: 30,
  /** Of all the covered files, in JSON: a report has to fit in a request. */
  coveredFilesBytes: 300_000,
  failedTests: 50,
  failureLength: 500,
  /** Of each list of packages. */
  packages: 100,
  /** Of each list of a whole lockfile. */
  lockedPackages: 500,
  versionLength: 100,
  licenseLength: 100,
  exports: 1000,
  signatureLength: 1000,
} as const;

export interface MetricReportInput extends CommitInput {
  tool: MetricTool;
  /** The part of the repository measured: a package of a monorepo. */
  project: string;
  /** On the base branch, outside a pull request: what is followed over time. */
  isMainline: boolean;
  /** One at least. The first one sums the report up. */
  metrics: Metric[];
  /** No one has to accept what got worse: it only informs. */
  skipsReview?: boolean;
  details?: Exclude<MetricDetails, ApiChanges>;
  /** With the tool `api` only: the server compares them with those of the base. */
  exports?: ApiExport[];
  /** With the tool `coverage` only. */
  coverage?: CoverageFiles;
  /** With the tool `dependencies` only. */
  packages?: LockedPackages;
}
