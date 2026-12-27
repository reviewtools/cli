import { expect, test } from "vitest";
import { buildCoverageReport, toRanges } from "./buildCoverageReport.ts";
import type { FileCoverage } from "./parseLcov.ts";
import { createFileCoverage } from "./parseLcov.ts";

const limits = { lines: { min: 80 }, changedLines: { min: 90 } };

const cover = (hits: number[]): FileCoverage => ({
  ...createFileCoverage(),
  lines: new Map(hits.map((count, index) => [index + 1, count])),
});

test("lines that follow each other are a range", () => {
  expect(toRanges([10, 3, 1, 2, 11])).toEqual([
    [1, 3],
    [10, 11],
  ]);
});

test("is rounded down: almost everything is not everything", () => {
  const files = new Map([
    ["a.ts", cover([...Array.from({ length: 99_999 }, () => 1), 0])],
  ]);
  const { metrics, details } = buildCoverageReport({
    coverage: { files, unknownFiles: new Map() },
    changedLines: new Map(),
    limits,
  });
  expect(metrics).toEqual([
    {
      name: "Lines",
      value: 99.99,
      unit: "percent",
      better: "higher",
      limits: { min: 80 },
    },
  ]);
  expect(details).toBe(undefined);
});

test("has branches and functions when a file has some", () => {
  const coverage = {
    ...cover([1]),
    branches: new Map([
      ["1,0,0", 1],
      ["1,0,1", 0],
    ]),
    functions: new Map([["a", 0]]),
  };
  const { metrics } = buildCoverageReport({
    coverage: { files: new Map(), unknownFiles: new Map([["?", coverage]]) },
    changedLines: new Map(),
    limits,
  });
  expect(metrics.map(({ name, value }) => [name, value])).toEqual([
    ["Lines", 100],
    ["Branches", 50],
    ["Functions", 0],
  ]);
});

test("only the changed lines that are instrumented count", () => {
  const { metrics, details } = buildCoverageReport({
    coverage: {
      files: new Map([
        ["a.ts", cover([1, 0, 0, 1, 0])],
        ["b.ts", cover([0])],
      ]),
      unknownFiles: new Map(),
    },
    changedLines: new Map([
      ["a.ts", new Set([1, 2, 3, 100])],
      ["README.md", new Set([1])],
    ]),
    limits,
  });
  expect(metrics.at(-1)).toEqual({
    name: "Changed lines",
    value: 33.33,
    unit: "percent",
    better: "higher",
    limits: { min: 90 },
  });
  expect(details).toEqual({
    kind: "uncovered-lines",
    files: [{ path: "a.ts", lines: [[2, 3]] }],
  });
});

test("keeps the files and the ranges that fit, the worst files first", () => {
  const files = new Map(
    Array.from({ length: 120 }, (_, index) => [
      `${index}.ts`,
      cover(Array.from({ length: index + 1 }, (__, line) => line % 2)),
    ]),
  );
  const { details } = buildCoverageReport({
    coverage: { files, unknownFiles: new Map() },
    changedLines: new Map(
      [...files].map(([path, { lines }]) => [path, new Set(lines.keys())]),
    ),
    limits,
  });
  if (details?.kind !== "uncovered-lines") throw new Error("No details");
  expect(details.files).toHaveLength(100);
  expect(details.files[0]?.path).toBe("118.ts");
  expect(details.files[0]?.lines).toHaveLength(50);
});
