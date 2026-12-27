import type {
  CoverageFiles,
  Metric,
  MetricLimits,
  MetricReportInput,
  UncoveredFile,
} from "@reviewtools/shared";
import { metricReportLimits } from "@reviewtools/shared";
import type { ChangedLines } from "../git/parseDiff.ts";
import { listCoveredFiles } from "./listCoveredFiles.ts";
import type { MergedCoverage } from "./mergeLcov.ts";
import { toRanges } from "./toRanges.ts";

export interface CoverageLimits {
  lines: MetricLimits;
  changedLines: MetricLimits;
}

interface BuildCoverageReportParams {
  coverage: MergedCoverage;
  changedLines: ChangedLines;
  limits: CoverageLimits;
}

interface CoverageReport {
  /** None when no line is instrumented. */
  metrics: Metric[];
  details?: MetricReportInput["details"];
  coverage: CoverageFiles;
}

interface Count {
  covered: number;
  total: number;
}

const countHits = (groups: Iterable<Iterable<number>>): Count => {
  const count = { covered: 0, total: 0 };
  for (const group of groups) {
    for (const hits of group) {
      count.total++;
      if (hits > 0) count.covered++;
    }
  }
  return count;
};

/** Rounded down: 99.999% is not everything. */
const toPercent = ({ covered, total }: Count): number =>
  Math.floor((covered * 10_000) / total) / 100;

const toMetrics = (
  name: string,
  count: Count,
  limits?: MetricLimits,
): Metric[] =>
  count.total === 0
    ? []
    : [
        {
          name,
          value: toPercent(count),
          unit: "percent",
          better: "higher",
          ratio: { part: count.covered, whole: count.total },
          ...(limits ? { limits } : {}),
        },
      ];

interface ChangedFile {
  path: string;
  /** Hits of the changed lines that are instrumented. */
  hits: Map<number, number>;
}

const listChangedFiles = (
  { files }: MergedCoverage,
  changedLines: ChangedLines,
): ChangedFile[] =>
  [...changedLines].map(([path, lines]) => {
    const instrumented = files.get(path)?.lines ?? new Map<number, number>();
    return {
      path,
      hits: new Map([...instrumented].filter(([line]) => lines.has(line))),
    };
  });

/** Those with the most lines first, should there be too many. */
const listUncoveredFiles = (files: readonly ChangedFile[]): UncoveredFile[] =>
  files
    .map(({ path, hits }) => ({
      path,
      lines: [...hits].flatMap(([line, count]) => (count > 0 ? [] : [line])),
    }))
    .filter(
      ({ path, lines }) =>
        lines.length > 0 && path.length <= metricReportLimits.pathLength,
    )
    .toSorted((a, b) => b.lines.length - a.lines.length)
    .slice(0, metricReportLimits.uncoveredFiles)
    .map(({ path, lines }) => ({
      path,
      lines: toRanges(lines).slice(0, metricReportLimits.rangesPerFile),
    }));

export const buildCoverageReport = ({
  coverage,
  changedLines,
  limits,
}: BuildCoverageReportParams): CoverageReport => {
  const all = [...coverage.files.values(), ...coverage.unknownFiles.values()];
  const changedFiles = listChangedFiles(coverage, changedLines);
  const uncovered = listUncoveredFiles(changedFiles);
  return {
    metrics: [
      ...toMetrics(
        "Lines",
        countHits(all.map(({ lines }) => lines.values())),
        limits.lines,
      ),
      ...toMetrics(
        "Branches",
        countHits(all.map(({ branches }) => branches.values())),
      ),
      ...toMetrics(
        "Functions",
        countHits(all.map(({ functions }) => functions.values())),
      ),
      ...toMetrics(
        "Changed lines",
        countHits(changedFiles.map(({ hits }) => hits.values())),
        limits.changedLines,
      ),
    ],
    ...(uncovered.length > 0
      ? { details: { kind: "uncovered-lines", files: uncovered } }
      : {}),
    coverage: listCoveredFiles({ coverage, changedLines }),
  };
};
