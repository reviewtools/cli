/** Times each was run. */
export interface FileCoverage {
  lines: Map<number, number>;
  branches: Map<string, number>;
  functions: Map<string, number>;
}

export interface LcovRecord extends FileCoverage {
  /** The file as the tool wrote it. */
  source: string;
}

export const createFileCoverage = (): FileCoverage => ({
  lines: new Map(),
  branches: new Map(),
  functions: new Map(),
});

const addHits = <Key>(
  hits: Map<Key, number>,
  key: Key,
  added: number,
): void => {
  hits.set(key, (hits.get(key) ?? 0) + added);
};

export const addCoverage = (
  coverage: FileCoverage,
  added: FileCoverage,
): void => {
  for (const [line, hits] of added.lines) addHits(coverage.lines, line, hits);
  for (const [branch, hits] of added.branches) {
    addHits(coverage.branches, branch, hits);
  }
  for (const [name, hits] of added.functions) {
    addHits(coverage.functions, name, hits);
  }
};

/** Two functions of a file may share a name: `render` and `render#1`. */
const createNamer = (): ((name: string) => string) => {
  const counts = new Map<string, number>();
  return (name) => {
    const count = counts.get(name) ?? 0;
    counts.set(name, count + 1);
    return count === 0 ? name : `${name}#${count}`;
  };
};

/** Only what is counted: the totals a tool adds are not read. */
export const parseLcov = (text: string): LcovRecord[] => {
  const records: LcovRecord[] = [];
  let record: LcovRecord | undefined;
  let nameDeclared = createNamer();
  let nameRun = createNamer();
  for (const line of text.split(/\r?\n/)) {
    const separator = line.indexOf(":");
    const field = line.slice(0, Math.max(separator, 0));
    const value = line.slice(separator + 1);
    if (field === "SF") {
      record = { source: value, ...createFileCoverage() };
      records.push(record);
      nameDeclared = createNamer();
      nameRun = createNamer();
      continue;
    }
    if (!record) continue;
    if (field === "DA") {
      const [, number, hits] = /^(\d+),(\d+)/.exec(value) ?? [];
      if (number) addHits(record.lines, Number(number), Number(hits));
    } else if (field === "BRDA") {
      // `-` when the line itself was never run.
      const [, branch, hits] = /^(\d+,.+),(-|\d+)$/.exec(value) ?? [];
      if (branch) addHits(record.branches, branch, Number(hits) || 0);
    } else if (field === "FN") {
      const [, name] = /^\d+,(?:\d+,)?(.+)$/.exec(value) ?? [];
      if (name) addHits(record.functions, nameDeclared(name), 0);
    } else if (field === "FNDA" || field === "FNA") {
      // `FNA:<index>,<hits>,<name>` since LCOV 2.2.
      const [, hits, name] =
        (field === "FNDA" ? /^(\d+),(.+)$/ : /^\d+,(\d+),(.+)$/).exec(value) ??
        [];
      if (name) addHits(record.functions, nameRun(name), Number(hits));
    }
  }
  return records;
};
