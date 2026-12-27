import { readTextFile } from "../files/readTextFile.ts";
import type { RunContext } from "../report/createMetricReporter.ts";
import { createMetricReporter } from "../report/createMetricReporter.ts";
import type { MetricsCommand } from "./parseMetrics.ts";
import { readMetrics } from "./readMetrics.ts";

export const runMetrics = async ({
  cwd,
  env,
  project,
  baseBranch,
  pullRequest,
  source,
  skipsReview,
}: MetricsCommand & RunContext): Promise<void> => {
  const reporter = createMetricReporter({
    cwd,
    env,
    tool: "metrics",
    project,
    baseBranch,
    pullRequest,
  });
  const metrics =
    source.kind === "metric"
      ? [source.metric]
      : readMetrics(await readTextFile(cwd, source.path));
  await reporter.send({ metrics, skipsReview });
};
