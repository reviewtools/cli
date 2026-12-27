import type { PackageVersion } from "@reviewtools/shared";

/** The ranges a package.json asks for, by name. */
export type RequestedPackages = Record<string, string>;

/** Those of a package.json, or what a lockfile keeps of it. */
export interface Manifest {
  dependencies?: RequestedPackages;
  devDependencies?: RequestedPackages;
  optionalDependencies?: RequestedPackages;
  peerDependencies?: RequestedPackages;
}

/**
 * The packages a lockfile installs, once for each version; not those of the
 * repository itself. Throws a `TypeError` that says why it cannot be read.
 */
export type LockfileParser = (
  content: string,
  /** The package.json files, for a lockfile that does not hold them. */
  readManifests: () => Manifest[],
) => PackageVersion[];
