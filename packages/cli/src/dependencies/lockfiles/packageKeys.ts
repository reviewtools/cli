import { metricReportLimits } from "@reviewtools/shared";
import type { PackageVersion } from "@reviewtools/shared";
import { cutPath } from "../../files/cutPath.ts";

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

/** Each version once, direct when one of the package.json files asks for it. */
export const listPackages = (
  references: Iterable<PackageReference>,
  directKeys: ReadonlySet<string>,
): PackageVersion[] => {
  const packages = new Map<string, PackageVersion>();
  for (const { name, version } of references) {
    const key = toKey({ name, version });
    const isDirect = directKeys.has(key) || packages.get(key)?.isDirect;
    packages.set(key, {
      name,
      version: cleanVersion(version),
      isDirect: isDirect ?? false,
    });
  }
  return [...packages.values()];
};
