import type { LockfileParser, RequestedPackages } from "./LockfileParser.ts";
import type { PackageReference } from "./packageKeys.ts";
import { isLocal, listPackages, toKey } from "./packageKeys.ts";

interface LockedEntry {
  /** When it is installed under another name. */
  name?: string;
  version?: string;
  resolved?: string;
  /** To a directory of the repository. */
  link?: boolean;
  dependencies?: RequestedPackages;
  devDependencies?: RequestedPackages;
  optionalDependencies?: RequestedPackages;
  peerDependencies?: RequestedPackages;
}

const modules = "node_modules/";

const readReference = (
  path: string,
  { name, version, resolved = "", link }: LockedEntry,
): PackageReference | undefined => {
  if (link || version === undefined || isLocal(resolved)) return undefined;
  return {
    name: name ?? path.slice(path.lastIndexOf(modules) + modules.length),
    // The commit of a git repository moves, and its version does not.
    version: resolved.startsWith("git") ? resolved : version,
  };
};

/** Where npm finds a package from a directory: there, or in one above. */
const findInstalled = (
  entries: Record<string, LockedEntry>,
  directory: string,
  name: string,
): string | undefined => {
  const folders = directory === "" ? [] : directory.split("/");
  for (let count = folders.length; count >= 0; count--) {
    const path = [...folders.slice(0, count), `${modules}${name}`].join("/");
    if (Object.hasOwn(entries, path)) return path;
  }
  return undefined;
};

/** Of npm 7 and later: v2 and v3. */
export const parsePackageLock: LockfileParser = (content) => {
  const { lockfileVersion, packages: entries } = JSON.parse(content) as {
    lockfileVersion?: number;
    packages?: Record<string, LockedEntry>;
  };
  if (!entries) {
    throw new TypeError(
      lockfileVersion === 1
        ? "version 1 is not supported: write it again with `npm install --lockfile-version 3`"
        : "it has no packages",
    );
  }
  const references = new Map<string, PackageReference>();
  const directPaths = new Set<string>();
  for (const [path, entry] of Object.entries(entries)) {
    if (path.includes(modules)) {
      const reference = readReference(path, entry);
      if (reference) references.set(path, reference);
      continue;
    }
    // The root, as "", and the packages of its workspaces.
    for (const name of Object.keys({
      ...entry.dependencies,
      ...entry.devDependencies,
      ...entry.optionalDependencies,
      ...entry.peerDependencies,
    })) {
      const installed = findInstalled(entries, path, name);
      if (installed !== undefined) directPaths.add(installed);
    }
  }
  const directKeys = [...references].flatMap(([path, reference]) =>
    directPaths.has(path) ? [toKey(reference)] : [],
  );
  return listPackages(references.values(), new Set(directKeys));
};
