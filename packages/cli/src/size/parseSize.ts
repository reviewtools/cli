import { parseArgs } from "node:util";
import type { MetricLimits } from "@reviewtools/shared";
import type { CommandDefinition } from "../command/CommandDefinition.ts";
import { environmentUsage } from "../command/environmentUsage.ts";
import { parseMetricName, parsePatterns } from "../command/parseValues.ts";
import type { ProjectCommand } from "../command/projectOptions.ts";
import {
  parseProject,
  projectOptions,
  projectUsage,
  reviewOptions,
  reviewUsage,
} from "../command/projectOptions.ts";
import type { Compression } from "./measureFile.ts";
import { compressions, isCompression } from "./measureFile.ts";
import { parseByteSize } from "./parseByteSize.ts";

export interface SizeCommand extends ProjectCommand {
  name: "size";
  patterns: string[];
  compression: Compression;
  isTotalOnly: boolean;
  totalName: string;
  /** Whether what is in the bundle is measured too, from its source maps. */
  hasModules: boolean;
  /** On the total. */
  limits: MetricLimits;
  skipsReview: boolean;
}

const parseSizeLimit = (
  option: string,
  value: string | undefined,
): number | undefined => {
  if (value === undefined) return undefined;
  const size = parseByteSize(value);
  if (size === undefined) {
    throw new TypeError(`${option} must be a size, as 300kB, 1.5MB or 500`);
  }
  return size;
};

export const sizeDefinition: CommandDefinition<SizeCommand> = {
  summary: "Measures files: a bundle, node_modules",
  usage: `Usage: reviewtools size --project <name> [options] <path|glob>...

Measures the files, and every file under a directory. Symbolic links are not
followed.

Options:
${projectUsage}
  --compression <gzip|brotli|none>
    How each file is compressed before it is measured: gzip by default.
  --total [--name <name>]
    Sends the total alone, under this name: Total by default.
  --modules
    Adds the size of each npm package and of each folder of your sources in the
    JavaScript files, read from their source maps: <file>.map, or the one the
    file names. Compressed, they are estimates: the size of a file, shared out as
    its uncompressed bytes are. Source maps are neither sent nor measured.
  --max <size>
    The largest total allowed, as 300kB, 1.5MB or 500 (bytes).
  --max-increase <size>
    How much more than the base the total may be, before someone has to accept
    it in the pull request.
${reviewUsage}

${environmentUsage}`,
  parse: (args) => {
    const { values, positionals } = parseArgs({
      args,
      allowPositionals: true,
      options: {
        ...projectOptions,
        ...reviewOptions,
        compression: { type: "string", default: "gzip" },
        total: { type: "boolean", default: false },
        name: { type: "string" },
        modules: { type: "boolean", default: false },
        max: { type: "string" },
        "max-increase": { type: "string" },
      },
    });
    const { compression, total: isTotalOnly, name } = values;
    if (!isCompression(compression)) {
      throw new TypeError(
        `--compression must be one of ${compressions.join(", ")}`,
      );
    }
    if (name !== undefined && !isTotalOnly) {
      throw new TypeError("--name goes with --total");
    }
    return {
      name: "size",
      ...parseProject(values),
      patterns: parsePatterns(positionals),
      compression,
      isTotalOnly,
      hasModules: values.modules,
      totalName: parseMetricName(name ?? "Total"),
      limits: {
        max: parseSizeLimit("--max", values.max),
        maxIncrease: parseSizeLimit("--max-increase", values["max-increase"]),
      },
      skipsReview: values["no-review"],
    };
  },
};
