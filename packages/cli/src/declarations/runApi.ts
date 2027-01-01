import { dirname, relative, sep } from "node:path";
import type { ApiExport } from "@reviewtools/shared";
import { CliError } from "../CliError.ts";
import { listFiles } from "../files/listFiles.ts";
import type { RunContext } from "../report/createMetricReporter.ts";
import { createMetricReporter } from "../report/createMetricReporter.ts";
import { limitExports } from "./limitExports.ts";
import { createExportLister } from "./listExports.ts";
import { loadTypeScript } from "./loadTypeScript.ts";
import type { ApiCommand } from "./parseApi.ts";

/** The directory that holds all of them. */
const findCommonDirectory = (paths: readonly string[]): string => {
  let directory = dirname(paths[0]!);
  while (!paths.every((path) => path.startsWith(`${directory}${sep}`))) {
    const parent = dirname(directory);
    if (parent === directory) break;
    directory = parent;
  }
  return directory;
};

const listAllExports = async (
  cwd: string,
  entries: readonly string[],
): Promise<ApiExport[]> => {
  const parser = await loadTypeScript(cwd);
  try {
    const listExports = createExportLister({ parser, cwd });
    const directory = findCommonDirectory(entries);
    return entries.flatMap((entry) => {
      const exports = listExports(entry);
      if (exports.length === 0) {
        throw new CliError(`${relative(cwd, entry)} exports nothing`);
      }
      if (entries.length === 1) return exports;
      const prefix = relative(directory, entry).split(sep).join("/");
      return exports.map(({ name, signature }) => ({
        name: `${prefix}#${name}`,
        signature,
      }));
    });
  } finally {
    parser.close();
  }
};

export const runApi = async ({
  cwd,
  env,
  project,
  baseBranch,
  pullRequest,
  patterns,
  skipsReview,
}: ApiCommand & RunContext): Promise<void> => {
  const reporter = createMetricReporter({
    cwd,
    env,
    tool: "api",
    project,
    baseBranch,
    pullRequest,
  });
  const entries = await listFiles({ cwd, patterns });
  const exports = limitExports(
    // The order of the files of a glob, or of the statements, means nothing.
    (await listAllExports(cwd, entries.toSorted())).toSorted((a, b) =>
      a.name < b.name ? -1 : 1,
    ),
  );
  await reporter.send({
    metrics: [
      {
        name: "Exports",
        value: exports.length,
        unit: "count",
        better: "neutral",
      },
    ],
    exports,
    skipsReview,
  });
};
