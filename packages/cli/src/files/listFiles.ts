import type { Dirent, Stats } from "node:fs";
import { lstatSync } from "node:fs";
import { glob, readdir } from "node:fs/promises";
import { join, resolve } from "node:path";
import { CliError } from "../CliError.ts";

interface ListFilesParams {
  cwd: string;
  /** Paths, or globs when nothing has that name. */
  patterns: readonly string[];
}

/**
 * The absolute path of each file, once, with those under the directories.
 * Symbolic links are left out.
 */
export const listFiles = async ({
  cwd,
  patterns,
}: ListFilesParams): Promise<string[]> => {
  const files = new Set<string>();
  const directories = new Set<string>();

  const add = async (path: string, entry: Dirent | Stats): Promise<void> => {
    if (entry.isFile()) files.add(path);
    if (!entry.isDirectory() || directories.has(path)) return;
    directories.add(path);
    for (const child of await readdir(path, { withFileTypes: true })) {
      await add(join(path, child.name), child);
    }
  };

  /** False when there is nothing there. */
  const addPath = async (path: string): Promise<boolean> => {
    const stats = lstatSync(path, { throwIfNoEntry: false });
    if (stats) await add(path, stats);
    return stats !== undefined;
  };

  for (const pattern of patterns) {
    // First as a path: `app/[locale]` is a directory of some frameworks.
    if (await addPath(resolve(cwd, pattern))) continue;
    for await (const match of glob(pattern, { cwd })) {
      await addPath(resolve(cwd, match));
    }
  }
  if (files.size === 0) {
    throw new CliError(`No file found: ${patterns.join(" ")}`);
  }
  return [...files];
};
