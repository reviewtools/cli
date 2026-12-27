import type { ResolveSource } from "./createSourceResolver.ts";
import type { FileCoverage } from "./parseLcov.ts";
import { addCoverage, createFileCoverage, parseLcov } from "./parseLcov.ts";

export interface LcovFile {
  path: string;
  content: string;
}

export interface MergedCoverage {
  /** By path from the root of the repository. */
  files: Map<string, FileCoverage>;
  /** Of files that are not here, by path as written. */
  unknownFiles: Map<string, FileCoverage>;
}

interface MergeLcovParams {
  lcovFiles: readonly LcovFile[];
  resolveSource: ResolveSource;
}

/** The same file in several of them, as of sharded tests, is counted once. */
export const mergeLcov = ({
  lcovFiles,
  resolveSource,
}: MergeLcovParams): MergedCoverage => {
  const files = new Map<string, FileCoverage>();
  const unknownFiles = new Map<string, FileCoverage>();
  for (const { path: lcovPath, content } of lcovFiles) {
    for (const { source, ...coverage } of parseLcov(content)) {
      const path = resolveSource({ source, lcovPath });
      const group = path === undefined ? unknownFiles : files;
      const key = path ?? source;
      const merged = group.get(key) ?? createFileCoverage();
      addCoverage(merged, coverage);
      group.set(key, merged);
    }
  }
  return { files, unknownFiles };
};
