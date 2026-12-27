import { parseArgs } from "node:util";
import type { CommandDefinition } from "../command/CommandDefinition.ts";
import { environmentUsage } from "../command/environmentUsage.ts";
import type { ProjectCommand } from "../command/projectOptions.ts";
import {
  parseProject,
  projectOptions,
  projectUsage,
} from "../command/projectOptions.ts";
import { lockfileNames } from "./lockfiles/lockfileParsers.ts";

export interface DependenciesCommand extends ProjectCommand {
  name: "dependencies";
  /** The one of the directory when it is not given. */
  lockfile: string | undefined;
  /** Whether npm is asked for the advisories. */
  isAudited: boolean;
  maxPackages: number | undefined;
  maxDuplicates: number | undefined;
}

const parseCount = (
  option: string,
  value: string | undefined,
): number | undefined => {
  if (value === undefined) return undefined;
  if (!/^\d{1,9}$/.test(value)) {
    throw new TypeError(`${option} must be a whole number, zero or more`);
  }
  return Number(value);
};

export const dependenciesDefinition: CommandDefinition<DependenciesCommand> = {
  summary: "Lists the packages a pull request adds, updates and removes",
  usage: `Usage: reviewtools dependencies --project <name> [options]

Counts the packages of a lockfile, and lists those in several versions. In a
pull request, lists what changed since the base: packages added, with their
license and their size when they are installed, updated and removed. The lockfile
is read from the commits: ${lockfileNames.join(", ")}.

Options:
${projectUsage}
  --lockfile <path>
    The one of the current directory by default.
  --audit
    Counts and lists the known vulnerabilities, and tells those of the packages
    added or updated. Sends the name and the version of every package of the lockfile to
    registry.npmjs.org, those of private packages included. Without this option,
    nothing is sent there.
  --max-packages <number>
    The most packages allowed, each version counted.
  --max-duplicates <number>
    The most packages allowed in several versions.

${environmentUsage}`,
  parse: (args) => {
    const { values } = parseArgs({
      args,
      options: {
        ...projectOptions,
        lockfile: { type: "string" },
        audit: { type: "boolean", default: false },
        "max-packages": { type: "string" },
        "max-duplicates": { type: "string" },
      },
    });
    return {
      name: "dependencies",
      ...parseProject(values),
      lockfile: values.lockfile,
      isAudited: values.audit,
      maxPackages: parseCount("--max-packages", values["max-packages"]),
      maxDuplicates: parseCount("--max-duplicates", values["max-duplicates"]),
    };
  },
};
