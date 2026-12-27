import { metricReportLimits } from "@reviewtools/shared";
import type { PackageVersion } from "@reviewtools/shared";
import { cutPath } from "../../files/cutPath.ts";
import type { Manifest, RequestedPackages } from "./LockfileParser.ts";

export interface PackageReference {
  name: string;
  /** A version, or where a package that is not of a registry comes from. */
  version: string;
}

/** Of `name@version`, `@scope/name@version`; undefined without a version. */
export const splitKey = (key: string): PackageReference | undefined => {
  const separator = key.indexOf("@", 1);
  if (separator === -1) return undefined;
  return { name: key.slice(0, separator), version: key.slice(separator + 1) };
};

export const toKey = ({ name, version }: PackageReference): string =>
  `${name}@${version}`;

/** A directory of the repository, or beside it: not a package it installs. */
export const isLocal = (version: string): boolean =>
  /^(?:file|link|portal|root|workspace):/.test(version);

/**
 * Its end is what tells the commit of a git url from another. The url may hold
 * the password of a private repository.
 */
const cleanVersion = (version: string): string =>
  cutPath(
    version.replace(/(:\/\/)[^/@]*:[^/@]*@/, "$1"),
    metricReportLimits.versionLength,
  );

/** What the package.json files ask for. */
export interface DirectPackages<Packages> {
  runtime: Packages;
  dev: Packages;
}

/** A peer is for development when that is what installs it. */
export const splitManifest = ({
  dependencies,
  devDependencies,
  optionalDependencies,
  peerDependencies,
}: Manifest): DirectPackages<RequestedPackages> => {
  // Written by hand, any of them may be null.
  const dev = { ...devDependencies };
  const peers = Object.entries({ ...peerDependencies }).filter(
    ([name]) => !Object.hasOwn(dev, name),
  );
  return {
    runtime: {
      ...Object.fromEntries(peers),
      ...dependencies,
      ...optionalDependencies,
    },
    dev,
  };
};

/**
 * Each version once, direct when one of the package.json files asks for it, and
 * for development when none asks for it otherwise.
 */
export const listPackages = (
  references: Iterable<PackageReference>,
  { runtime, dev }: DirectPackages<ReadonlySet<string>>,
): PackageVersion[] => {
  const packages = new Map<string, PackageVersion>();
  for (const { name, version } of references) {
    const key = toKey({ name, version });
    const isDev = dev.has(key) && !runtime.has(key);
    packages.set(key, {
      name,
      version: cleanVersion(version),
      isDirect: isDev || runtime.has(key),
      ...(isDev ? { isDev } : {}),
    });
  }
  return [...packages.values()];
};
