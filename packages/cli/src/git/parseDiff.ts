/** Lines of each file that are new or changed, by its path. */
export type ChangedLines = ReadonlyMap<string, ReadonlySet<number>>;

const readCount = (count: string | undefined): number =>
  count === undefined ? 1 : Number(count);

/** Of `git diff --unified=0`. Paths are from the root of the repository. */
export const parseDiff = (diff: string): ChangedLines => {
  const files = new Map<string, Set<number>>();
  let current: Set<number> | undefined;
  /** Lines of the hunk still to come: one of them may look like a header. */
  let remaining = 0;
  for (const line of diff.split("\n")) {
    if (remaining > 0) {
      if (!line.startsWith("\\")) remaining--;
      continue;
    }
    if (line.startsWith("+++ ")) {
      // Git ends a path that holds a space with a tab.
      const path = /^\+\+\+ b\/(.*?)\t?$/.exec(line)?.[1];
      current = path === undefined ? undefined : new Set();
      if (path !== undefined && current) files.set(path, current);
      continue;
    }
    const hunk = /^@@ -\d+(?:,(\d+))? \+(\d+)(?:,(\d+))? @@/.exec(line);
    if (!hunk) continue;
    const added = readCount(hunk[3]);
    remaining = readCount(hunk[1]) + added;
    const first = Number(hunk[2]);
    for (let index = 0; index < added; index++) current?.add(first + index);
  }
  return files;
};
