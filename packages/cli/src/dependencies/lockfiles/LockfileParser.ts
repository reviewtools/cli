import type { PackageVersion } from "@reviewtools/shared";

/** The ranges a package.json asks for, by name. */
export type RequestedPackages = Record<string, string>;

/**
 * The packages a lockfile installs, once for each version; not those of the
 * repository itself. Throws a `TypeError` that says why it cannot be read.
 */
export type LockfileParser = (
  content: string,
  /** Of the package.json files, for a lockfile that does not hold them. */
  readRequested: () => RequestedPackages[],
) => PackageVersion[];
