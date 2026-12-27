import { readFile } from "node:fs/promises";
import { CliError } from "../CliError.ts";
import { listFiles } from "../files/listFiles.ts";
import { createGit } from "../git/createGit.ts";
import type { ChangedLines } from "../git/parseDiff.ts";
import { readChangedLines } from "../git/readChangedLines.ts";
import type { RunContext } from "../report/createMetricReporter.ts";
import { createMetricReporter } from "../report/createMetricReporter.ts";
import { buildCoverageReport } from "./buildCoverageReport.ts";
import { createSourceResolver } from "./createSourceResolver.ts";
import type { LcovFile } from "./mergeLcov.ts";
import { mergeLcov } from "./mergeLcov.ts";
import type { CoverageCommand } from "./parseCoverage.ts";

export const runCoverage = async ({
  cwd,
  env,
  project,
  baseBranch,
  pullRequest,
  patterns,
  limits,
  skipsReview,
}: CoverageCommand & RunContext): Promise<void> => {
  const reporter = createMetricReporter({
    cwd,
    env,
    tool: "coverage",
    project,
    baseBranch,
    pullRequest,
  });
  const lcovFiles: LcovFile[] = [];
  for (const path of await listFiles({ cwd, patterns })) {
    lcovFiles.push({ path, content: await readFile(path, "utf8") });
  }

  const git = createGit(cwd);
  const coverage = mergeLcov({
    lcovFiles,
    resolveSource: createSourceResolver({
      cwd,
      root: git.run("rev-parse", "--show-toplevel"),
    }),
  });
  const changedLines: ChangedLines = reporter.isMainline
    ? new Map()
    : readChangedLines({ git, env, baseBranch, pullRequest });
  const report = buildCoverageReport({ coverage, changedLines, limits });
  if (report.metrics.length === 0) {
    throw new CliError(`No coverage of any line in ${patterns.join(" ")}`);
  }
  if (changedLines.size > 0 && coverage.unknownFiles.size > 0) {
    const [example] = coverage.unknownFiles.keys();
    console.warn(
      `Not found in this repository: ${example} (${coverage.unknownFiles.size} in all). Their changed lines are not measured.`,
    );
  }
  await reporter.send({ ...report, skipsReview });
};
