import { realpathSync, statSync } from "node:fs";
import { dirname, relative, resolve, sep } from "node:path";

interface CreateSourceResolverParams {
  cwd: string;
  /** Of the repository. */
  root: string;
}

interface ResolveSourceParams {
  /** As in the LCOV file. */
  source: string;
  lcovPath: string;
}

/** Resolves to the path from the root of the repository, with `/`. */
export type ResolveSource = (params: ResolveSourceParams) => string | undefined;

/** From the directory up to the root; alone when it is outside of it. */
const listParents = (directory: string, root: string): string[] => {
  const parents = [directory];
  if (!directory.startsWith(root + sep)) return parents;
  for (let parent = directory; parent !== root;) {
    parent = dirname(parent);
    parents.push(parent);
  }
  return parents;
};

/**
 * Finds the files an LCOV file is about. Tools write their paths from where the
 * tests ran, which nothing in the file says.
 */
export const createSourceResolver = ({
  cwd,
  root,
}: CreateSourceResolverParams): ResolveSource => {
  const realRoot = realpathSync(root);
  return ({ source, lcovPath }) => {
    const directories = [
      cwd,
      ...listParents(realpathSync(dirname(lcovPath)), realRoot),
    ];
    for (const directory of directories) {
      const path = resolve(directory, source);
      if (!statSync(path, { throwIfNoEntry: false })?.isFile()) continue;
      const realPath = realpathSync(path);
      if (!realPath.startsWith(realRoot + sep)) continue;
      return relative(realRoot, realPath).split(sep).join("/");
    }
    return undefined;
  };
};
