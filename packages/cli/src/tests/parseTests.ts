import { parseArgs } from "node:util";
import type { CommandDefinition } from "../command/CommandDefinition.ts";
import { parsePatterns } from "../command/parseValues.ts";
import type { ProjectCommand } from "../command/projectOptions.ts";
import {
  parseProject,
  projectOptions,
  projectUsage,
} from "../command/projectOptions.ts";

export interface TestsCommand extends ProjectCommand {
  name: "tests";
  patterns: string[];
}

export const testsDefinition: CommandDefinition<TestsCommand> = {
  summary: "Reads the results of tests, and lists the failed ones",
  usage: `Usage: reviewtools tests --project <name> [options] <junit xml file|glob>...

Counts the tests of JUnit XML files, which most tools write, and lists those that
failed. Reads REVIEWTOOLS_URL and REVIEWTOOLS_TOKEN.

Options:
${projectUsage}`,
  parse: (args) => {
    const { values, positionals } = parseArgs({
      args,
      allowPositionals: true,
      options: projectOptions,
    });
    return {
      name: "tests",
      ...parseProject(values),
      patterns: parsePatterns(positionals),
    };
  },
};
