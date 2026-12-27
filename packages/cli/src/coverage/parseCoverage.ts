import { parseArgs } from "node:util";
import type { CommandDefinition } from "../command/CommandDefinition.ts";
import { environmentUsage } from "../command/environmentUsage.ts";
import { parsePatterns, parsePercent } from "../command/parseValues.ts";
import type { ProjectCommand } from "../command/projectOptions.ts";
import {
  parseProject,
  projectOptions,
  projectUsage,
  reviewOptions,
  reviewUsage,
} from "../command/projectOptions.ts";
import type { CoverageLimits } from "./buildCoverageReport.ts";

export interface CoverageCommand extends ProjectCommand {
  name: "coverage";
  patterns: string[];
  limits: CoverageLimits;
  skipsReview: boolean;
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
    How much less than the base the coverage of the lines may be, before someone
    has to accept it in the pull request.
  --min-changed <percent>
    The least coverage of the changed lines allowed.
${reviewUsage}

${environmentUsage}`,
  parse: (args) => {
    const { values, positionals } = parseArgs({
      args,
      allowPositionals: true,
      options: {
        ...projectOptions,
        ...reviewOptions,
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
      skipsReview: values["no-review"],
    };
  },
};
