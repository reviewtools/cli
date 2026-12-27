import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import { CliError } from "../../CliError.ts";
import type { MeasuredFile } from "../buildSizeMetrics.ts";
import { sum } from "../buildSizeMetrics.ts";
import { getModuleName } from "./getModuleName.ts";
import { readSourceMap } from "./readSourceMap.ts";
import { roundShares } from "./roundShares.ts";
import { shareBytes } from "./shareBytes.ts";

export const notMappedName = "(not mapped)";

interface MeasureModulesParams {
  cwd: string;
  files: readonly MeasuredFile[];
}

/**
 * The size of what is in the JavaScript files, by module. Each file is shared
 * out as its uncompressed bytes are, so that the modules add up to its size.
 */
export const measureModules = async ({
  cwd,
  files,
}: MeasureModulesParams): Promise<Map<string, number>> => {
  const scripts = files.filter(({ path }) => /\.[cm]?js$/.test(path));
  if (scripts.length === 0) {
    throw new CliError("No .js, .mjs or .cjs file: --modules is about them");
  }
  const sizes = new Map<string, number>();
  const add = (name: string, size: number): void => {
    sizes.set(name, (sizes.get(name) ?? 0) + size);
  };
  let hasSourceMap = false;
  // One at a time: a source map may be larger than all the rest.
  for (const { path, size } of scripts) {
    const absolutePath = resolve(cwd, path);
    const content = await readFile(absolutePath, "utf8");
    const map = await readSourceMap(absolutePath, content);
    if (!map || content === "") {
      add(notMappedName, size);
      continue;
    }
    hasSourceMap = true;
    const shares = shareBytes(content, map.lines);
    const total = sum([...shares.values()]);
    for (const [source, bytes] of shares) {
      const name =
        source === undefined
          ? notMappedName
          : getModuleName({ source, directory: map.directory, cwd });
      add(name, (size * bytes) / total);
    }
  }
  if (!hasSourceMap) {
    throw new CliError(
      'No source map beside the JavaScript files: --modules reads them. Have your bundler write them, as `build.sourcemap: "hidden"` does in Vite and `devtool: "hidden-source-map"` in webpack.',
    );
  }
  return roundShares(sizes, sum(scripts.map(({ size }) => size)));
};
