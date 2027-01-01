import { parseArgs } from "node:util";
import type { CommandDefinition } from "../command/CommandDefinition.ts";
import { environmentUsage } from "../command/environmentUsage.ts";
import { parsePatterns } from "../command/parseValues.ts";
import type { ProjectCommand } from "../command/projectOptions.ts";
import {
  parseProject,
  projectOptions,
  projectUsage,
  reviewOptions,
  reviewUsage,
} from "../command/projectOptions.ts";

export interface ApiCommand extends ProjectCommand {
  name: "api";
  patterns: string[];
  /** No one has to accept what may break who uses the library. */
  skipsReview: boolean;
}

const parseFiles = (positionals: string[]): string[] => {
  const patterns = parsePatterns(positionals);
  const other = patterns.find((pattern) => !/\.d\.[cm]?ts$/.test(pattern));
  if (other !== undefined) {
    throw new TypeError(
      `${other} is not a declaration file: give those of the build, as dist/index.d.ts`,
    );
  }
  return patterns;
};

export const apiDefinition: CommandDefinition<ApiCommand> = {
  summary: "Tells what a pull request changes in what a library exports",
  usage: `Usage: reviewtools api --project <name> [options] <file.d.ts|glob>...

Sends the name and the signature of each export of the declaration files of a
library, to be compared with those of the base. Give the entries of the package,
once it is built: what they export from its other files is followed. Another
package, and a type that is not exported, stay a name.

Reads them with the TypeScript of the project: 5, 6, or 7.1 and later.

Options:
${projectUsage}
${reviewUsage}

${environmentUsage}`,
  parse: (args) => {
    const { values, positionals } = parseArgs({
      args,
      allowPositionals: true,
      options: { ...projectOptions, ...reviewOptions },
    });
    return {
      name: "api",
      ...parseProject(values),
      patterns: parseFiles(positionals),
      skipsReview: values["no-review"],
    };
  },
};
