import { relative, sep } from "node:path";
import { listFiles } from "../files/listFiles.ts";
import { mapInParallel } from "../files/mapInParallel.ts";
import type { RunContext } from "../report/createMetricReporter.ts";
import { createMetricReporter } from "../report/createMetricReporter.ts";
import { buildSizeMetrics } from "./buildSizeMetrics.ts";
import { measureFile } from "./measureFile.ts";
import type { SizeCommand } from "./parseSize.ts";

const parallelFiles = 8;

export const runSize = async ({
  cwd,
  env,
  project,
  baseBranch,
  pullRequest,
  patterns,
  compression,
  totalName,
  isTotalOnly,
  limits,
}: RunContext & SizeCommand): Promise<void> => {
  const reporter = createMetricReporter({
    cwd,
    env,
    tool: "size",
    project,
    baseBranch,
    pullRequest,
  });
  const files = await mapInParallel({
    items: await listFiles({ cwd, patterns }),
    parallel: parallelFiles,
    run: async (path) => ({
      path: relative(cwd, path).split(sep).join("/"),
      size: await measureFile(path, compression),
    }),
  });
  await reporter.send({
    metrics: buildSizeMetrics({ files, totalName, isTotalOnly, limits }),
  });
};
