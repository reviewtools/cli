import type { DependencyChanges } from "@reviewtools/shared";
import { metricReportLimits } from "@reviewtools/shared";

/** Of the 240 kB a report may take, what its metrics and commits leave. */
const maxBytes = 200_000;

const listNames = [
  "added",
  "removed",
  "changed",
  "duplicated",
  "vulnerabilities",
] as const;

/** Keeps the start of each list, and counts what is left out. */
export const limitChanges = (
  changes: Omit<DependencyChanges, "kind" | "omitted">,
): DependencyChanges => {
  const max = metricReportLimits.packages;
  const limited: DependencyChanges = {
    kind: "dependencies",
    added: changes.added.slice(0, max),
    removed: changes.removed.slice(0, max),
    changed: changes.changed.slice(0, max),
    duplicated: changes.duplicated.slice(0, max).map(({ name, versions }) => ({
      name,
      versions: versions.slice(0, max),
    })),
    vulnerabilities: changes.vulnerabilities.slice(0, max),
    omitted: 0,
  };
  while (Buffer.byteLength(JSON.stringify(limited)) > maxBytes) {
    const longest = listNames.toSorted(
      (a, b) =>
        JSON.stringify(limited[b]).length - JSON.stringify(limited[a]).length,
    )[0]!;
    limited[longest].pop();
  }
  for (const name of listNames) {
    limited.omitted += changes[name].length - limited[name].length;
  }
  return limited;
};
