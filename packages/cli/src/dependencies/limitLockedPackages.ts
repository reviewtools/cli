import type { DependencyChanges, LockedPackages } from "@reviewtools/shared";
import { metricReportLimits } from "@reviewtools/shared";
import {
  limitLists,
  limitVersions,
  maxListsBytes,
  weigh,
} from "./limitLists.ts";

/** Keeps the start of each list, in what the changes leave of a report. */
export const limitLockedPackages = (
  all: Omit<LockedPackages, "omitted">,
  changes: DependencyChanges | undefined,
): LockedPackages => {
  const duplicated = all.duplicated.map(limitVersions);
  const vulnerabilities = all.vulnerabilities && [...all.vulnerabilities];
  const omitted = limitLists({
    lists: vulnerabilities ? [duplicated, vulnerabilities] : [duplicated],
    maxItems: metricReportLimits.lockedPackages,
    maxBytes: maxListsBytes - (changes ? weigh(changes) : 0),
  });
  return {
    duplicated,
    ...(vulnerabilities ? { vulnerabilities } : {}),
    omitted,
  };
};
