import { readFile } from "node:fs/promises";
import { relative } from "node:path";
import { CliError } from "../CliError.ts";
import { listFiles } from "../files/listFiles.ts";
import type { RunContext } from "../report/createMetricReporter.ts";
import { createMetricReporter } from "../report/createMetricReporter.ts";
import { buildTestReport } from "./buildTestReport.ts";
import type { TestCase } from "./parseJunit.ts";
import { parseJunit } from "./parseJunit.ts";
import type { TestsCommand } from "./parseTests.ts";

export const runTests = async ({
  cwd,
  env,
  project,
  baseBranch,
  pullRequest,
  patterns,
}: RunContext & TestsCommand): Promise<void> => {
  const reporter = createMetricReporter({
    cwd,
    env,
    tool: "tests",
    project,
    baseBranch,
    pullRequest,
  });
  const tests: TestCase[] = [];
  for (const path of await listFiles({ cwd, patterns })) {
    const cases = parseJunit(await readFile(path, "utf8"));
    if (!cases) {
      throw new CliError(`${relative(cwd, path)} is not a JUnit XML report`);
    }
    // Not a spread in `push`: a report may hold more tests than arguments fit.
    for (const test of cases) tests.push(test);
  }
  await reporter.send(buildTestReport(tests));
};
