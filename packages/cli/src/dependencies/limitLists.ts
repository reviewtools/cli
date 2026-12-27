import type { DuplicatedPackage } from "@reviewtools/shared";
import { metricReportLimits } from "@reviewtools/shared";

/** Of the 240 kB a report may take, what its metrics and commits leave. */
export const maxListsBytes = 200_000;

export const weigh = (value: unknown): number =>
  Buffer.byteLength(JSON.stringify(value));

export const limitVersions = ({
  name,
  versions,
}: DuplicatedPackage): DuplicatedPackage => ({
  name,
  versions: versions.slice(0, metricReportLimits.packages),
});

interface LimitListsParams {
  /** Shortened in place, from their end: the start is what matters. */
  lists: unknown[][];
  /** Of each list. */
  maxItems: number;
  /** Of them all, in JSON. */
  maxBytes: number;
}

/** How many items were left out. */
export const limitLists = ({
  lists,
  maxItems,
  maxBytes,
}: LimitListsParams): number => {
  let omitted = 0;
  for (const list of lists) omitted += list.splice(maxItems).length;
  while (weigh(lists) > maxBytes && lists.some(({ length }) => length > 0)) {
    const longest = lists.toSorted((a, b) => weigh(b) - weigh(a))[0]!;
    longest.pop();
    omitted += 1;
  }
  return omitted;
};
