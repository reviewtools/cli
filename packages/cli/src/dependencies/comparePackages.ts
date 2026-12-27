import type {
  ChangedPackage,
  DependencyChanges,
  DuplicatedPackage,
  PackageVersion,
} from "@reviewtools/shared";

export type PackageChanges = Pick<
  DependencyChanges,
  "added" | "changed" | "duplicated" | "removed"
>;

const groupByName = (
  packages: readonly PackageVersion[],
): Map<string, PackageVersion[]> => Map.groupBy(packages, ({ name }) => name);

/** The most recent first. */
const compareVersions = (a: PackageVersion, b: PackageVersion): number =>
  b.version.localeCompare(a.version, "en", { numeric: true });

const toDuplicated = (
  name: string,
  packages: readonly PackageVersion[],
): DuplicatedPackage => ({
  name,
  versions: packages.toSorted(compareVersions).map(({ version }) => version),
});

/** Those in several versions, by name. */
export const listDuplicated = (
  packages: readonly PackageVersion[],
): DuplicatedPackage[] =>
  groupByName(packages)
    .entries()
    .filter(([, versions]) => versions.length > 1)
    .map(([name, versions]) => toDuplicated(name, versions))
    .toArray()
    .toSorted((a, b) => (a.name < b.name ? -1 : 1));

const getMajor = ({ version }: PackageVersion): string =>
  version.split(".", 1)[0]!;

const without = (
  packages: readonly PackageVersion[],
  others: readonly PackageVersion[],
): PackageVersion[] =>
  packages
    .filter(({ version }) => !others.some((other) => other.version === version))
    .toSorted(compareVersions);

const isSameMajor = (a: PackageVersion, b: PackageVersion): boolean =>
  getMajor(a) === getMajor(b);

/**
 * Each version that comes takes the place of one that goes: of the same major
 * when there is one, else the most recent. The others are added or removed.
 */
const pairVersions = (
  gone: readonly PackageVersion[],
  come: readonly PackageVersion[],
): Omit<PackageChanges, "duplicated"> => {
  const changed: ChangedPackage[] = [];
  const removed = [...gone];
  let added = [...come];
  for (const isMatch of [isSameMajor, () => true]) {
    added = added.filter((next) => {
      const index = removed.findIndex((previous) => isMatch(previous, next));
      if (index === -1) return true;
      const [previous] = removed.splice(index, 1);
      changed.push({
        name: next.name,
        from: previous!.version,
        to: next.version,
        isDirect: next.isDirect,
        ...(next.isDev ? { isDev: true } : {}),
      });
      return false;
    });
  }
  return { added, removed, changed };
};

const compareByName = (
  a: { name: string; isDirect: boolean },
  b: { name: string; isDirect: boolean },
): number =>
  Number(b.isDirect) - Number(a.isDirect) ||
  (a.name === b.name ? 0 : a.name < b.name ? -1 : 1);

/** Direct ones first, then by name. */
export const comparePackages = (
  base: readonly PackageVersion[],
  head: readonly PackageVersion[],
): PackageChanges => {
  const baseByName = groupByName(base);
  const headByName = groupByName(head);
  const changes: PackageChanges = {
    added: [],
    removed: [],
    changed: [],
    duplicated: [],
  };
  for (const name of new Set([...baseByName.keys(), ...headByName.keys()])) {
    const before = baseByName.get(name) ?? [];
    const after = headByName.get(name) ?? [];
    const pairs = pairVersions(without(before, after), without(after, before));
    changes.added.push(...pairs.added);
    changes.removed.push(...pairs.removed);
    changes.changed.push(...pairs.changed);
    if (after.length > 1 && before.length < 2) {
      changes.duplicated.push(toDuplicated(name, after));
    }
  }
  changes.added.sort(compareByName);
  changes.removed.sort(compareByName);
  changes.changed.sort(compareByName);
  changes.duplicated.sort((a, b) => (a.name < b.name ? -1 : 1));
  return changes;
};
