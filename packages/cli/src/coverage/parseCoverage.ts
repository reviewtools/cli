import { parseArgs } from "node:util";
import type { CommandDefinition } from "../command/CommandDefinition.ts";
import { environmentUsage } from "../command/environmentUsage.ts";
import { parsePatterns, parsePercent } from "../command/parseValues.ts";
import type { ProjectCommand } from "../command/projectOptions.ts";
import {
  parseProject,
  projectOptions,
  projectUsage,
} from "../command/projectOptions.ts";
import type { CoverageLimits } from "./buildCoverageReport.ts";

export interface CoverageCommand extends ProjectCommand {
  name: "coverage";
  patterns: string[];
  limits: CoverageLimits;
}

export const coverageDefinition: CommandDefinition<CoverageCommand> = {
  summary: "Reads the coverage of tests, and of the changed lines",
  usage: `Usage: reviewtools coverage --project <name> [options] <lcov file|glob>...

Reads LCOV files and merges them, as those of sharded tests. In a pull request
or on a branch, tells which changed lines no test runs.

Options:
${projectUsage}
  --min <percent>
    The least coverage of the lines allowed.
  --max-decrease <points>
    How much less than the base the coverage of the lines may be.
  --min-changed <percent>
    The least coverage of the changed lines allowed.

${environmentUsage}`,
  parse: (args) => {
    const { values, positionals } = parseArgs({
      args,
      allowPositionals: true,
      options: {
        ...projectOptions,
        min: { type: "string" },
        "max-decrease": { type: "string" },
        "min-changed": { type: "string" },
      },
    });
    return {
      name: "coverage",
      ...parseProject(values),
      patterns: parsePatterns(positionals),
      limits: {
        lines: {
          min: parsePercent("--min", values.min),
          maxDecrease: parsePercent("--max-decrease", values["max-decrease"]),
        },
        changedLines: {
          min: parsePercent("--min-changed", values["min-changed"]),
        },
      },
    };
  },
};
