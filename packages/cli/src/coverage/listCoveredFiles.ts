import type { CoverageFiles, CoveredFile } from "@reviewtools/shared";
import { metricReportLimits } from "@reviewtools/shared";
import type { ChangedLines } from "../git/parseDiff.ts";
import type { MergedCoverage } from "./mergeLcov.ts";
import { toRanges } from "./toRanges.ts";

interface ListCoveredFilesParams {
  coverage: MergedCoverage;
  changedLines: ChangedLines;
}

const countUncovered = ({ covered, total }: CoveredFile): number =>
  total - covered;

/** Those worth a look first, should there be too many. */
const compareFiles = (a: CoveredFile, b: CoveredFile): number =>
  Number(b.isChanged ?? false) - Number(a.isChanged ?? false) ||
  countUncovered(b) - countUncovered(a) ||
  (a.path < b.path ? -1 : 1);

/** Every file with a line to run, and those of its lines that no test runs. */
export const listCoveredFiles = ({
  coverage: { files, unknownFiles },
  changedLines,
}: ListCoveredFilesParams): CoverageFiles => {
  const measured = [...files]
    .filter(([, { lines }]) => lines.size > 0)
    .map(([path, { lines }]): CoveredFile => {
      const uncovered = [...lines].flatMap(([line, hits]) =>
        hits > 0 ? [] : [line],
      );
      return {
        path,
        covered: lines.size - uncovered.length,
        total: lines.size,
        uncovered: toRanges(uncovered).slice(
          0,
          metricReportLimits.uncoveredRanges,
        ),
        ...(changedLines.has(path) ? { isChanged: true } : {}),
      };
    });
  const unknown = [...unknownFiles.values()].filter(
    ({ lines }) => lines.size > 0,
  );

  const listed: CoveredFile[] = [];
  let bytes = 0;
  for (const file of measured.toSorted(compareFiles)) {
    if (listed.length === metricReportLimits.coveredFiles) break;
    if (file.path.length > metricReportLimits.pathLength) continue;
    // With the comma after it.
    bytes += Buffer.byteLength(JSON.stringify(file)) + 1;
    if (bytes > metricReportLimits.coveredFilesBytes) break;
    listed.push(file);
  }
  return {
    files: listed,
    omitted: measured.length + unknown.length - listed.length,
  };
};
