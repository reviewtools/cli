import type { LineRange } from "@reviewtools/shared";

/** Lines that follow each other are one range. */
export const toRanges = (lines: readonly number[]): LineRange[] => {
  const ranges: LineRange[] = [];
  for (const line of lines.toSorted((a, b) => a - b)) {
    const last = ranges.at(-1);
    if (last && line === last[1] + 1) last[1] = line;
    else ranges.push([line, line]);
  }
  return ranges;
};
