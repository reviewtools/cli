import type { LockfileParser, RequestedPackages } from "./LockfileParser.ts";
import type { PackageReference } from "./packageKeys.ts";
import { isLocal, listPackages, splitKey, toKey } from "./packageKeys.ts";

interface Workspace {
  name?: string;
  dependencies?: RequestedPackages;
  devDependencies?: RequestedPackages;
  optionalDependencies?: RequestedPackages;
  peerDependencies?: RequestedPackages;
}

interface BunLock {
  lockfileVersion?: number;
  workspaces?: Record<string, Workspace>;
  /** By name, or `parent/name` for another version; `name@version` first. */
  packages?: Record<string, [key: string, ...unknown[]]>;
}

/** Bun leaves a comma after the last item. */
const parseJsonc = (content: string): unknown =>
  JSON.parse(
    content.replaceAll(/("(?:\\.|[^"\\])*")|,(?=\s*[}\]])/g, (_, text) =>
      typeof text === "string" ? text : "",
    ),
  );

/** The text one: `bun.lockb` is not read. */
export const parseBunLock: LockfileParser = (content) => {
  const {
    lockfileVersion,
    workspaces = {},
    packages = {},
  } = parseJsonc(content) as BunLock;
  if (lockfileVersion === undefined) throw new TypeError("no lockfileVersion");
  const references = new Map<string, PackageReference>();
  for (const [path, [key]] of Object.entries(packages)) {
    const reference = splitKey(key);
    if (!reference) throw new TypeError(`${path} has no version`);
    if (!isLocal(reference.version)) references.set(path, reference);
  }
  const directKeys = new Set<string>();
  for (const workspace of Object.values(workspaces)) {
    for (const name of Object.keys({
      ...workspace.dependencies,
      ...workspace.devDependencies,
      ...workspace.optionalDependencies,
      ...workspace.peerDependencies,
    })) {
      const reference =
        references.get(`${workspace.name}/${name}`) ?? references.get(name);
      if (reference) directKeys.add(toKey(reference));
    }
  }
  return listPackages(references.values(), directKeys);
};
