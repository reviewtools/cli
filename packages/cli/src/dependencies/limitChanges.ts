import type { DependencyChanges } from "@reviewtools/shared";
import { metricReportLimits } from "@reviewtools/shared";
import { limitLists, limitVersions, maxListsBytes } from "./limitLists.ts";

/** Of the names of the lists, and what is around them. */
const envelopeBytes = 200;

/** Keeps the start of each list, and counts what is left out. */
export const limitChanges = (
  changes: Omit<DependencyChanges, "kind" | "omitted">,
): DependencyChanges => {
  const added = [...changes.added];
  const removed = [...changes.removed];
  const changed = [...changes.changed];
  const duplicated = changes.duplicated.map(limitVersions);
  const vulnerabilities = [...changes.vulnerabilities];
  const omitted = limitLists({
    lists: [added, removed, changed, duplicated, vulnerabilities],
    maxItems: metricReportLimits.packages,
    maxBytes: maxListsBytes - envelopeBytes,
  });
  return {
    kind: "dependencies",
    added,
    removed,
    changed,
    duplicated,
    vulnerabilities,
    omitted,
  };
};
