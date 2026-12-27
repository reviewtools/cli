import { relative, sep } from "node:path";
import { metricReportLimits } from "@reviewtools/shared";
import { listFiles } from "../files/listFiles.ts";
import { mapInParallel } from "../files/mapInParallel.ts";
import type { RunContext } from "../report/createMetricReporter.ts";
import { createMetricReporter } from "../report/createMetricReporter.ts";
import { buildSizeMetrics } from "./buildSizeMetrics.ts";
import { measureFile } from "./measureFile.ts";
import {
  addModuleMetrics,
  buildModuleMetrics,
} from "./modules/buildModuleMetrics.ts";
import { measureModules } from "./modules/measureModules.ts";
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
  hasModules,
  limits,
  skipsReview,
}: RunContext & SizeCommand): Promise<void> => {
  const reporter = createMetricReporter({
    cwd,
    env,
    tool: "size",
    project,
    baseBranch,
    pullRequest,
  });
  const paths = await listFiles({ cwd, patterns });
  const files = await mapInParallel({
    // Written for this measure: they are not a part of what is published.
    items: hasModules ? paths.filter((path) => !path.endsWith(".map")) : paths,
    parallel: parallelFiles,
    run: async (path) => ({
      path: relative(cwd, path).split(sep).join("/"),
      size: await measureFile(path, compression),
    }),
  });
  const modules = hasModules
    ? buildModuleMetrics(await measureModules({ cwd, files }))
    : [];
  const metrics = buildSizeMetrics({
    files,
    totalName,
    isTotalOnly,
    limits,
    maxMetrics: metricReportLimits.metrics - modules.length,
  });
  await reporter.send({
    metrics: addModuleMetrics(metrics, modules),
    skipsReview,
  });
};
