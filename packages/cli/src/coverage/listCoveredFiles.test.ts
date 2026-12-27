import { expect, test } from "vitest";
import { listCoveredFiles } from "./listCoveredFiles.ts";
import type { FileCoverage } from "./parseLcov.ts";
import { createFileCoverage } from "./parseLcov.ts";

const cover = (hits: number[]): FileCoverage => ({
  ...createFileCoverage(),
  lines: new Map(hits.map((count, index) => [index + 1, count])),
});

test("lists the changed files, then those with the most uncovered lines", () => {
  expect(
    listCoveredFiles({
      coverage: {
        files: new Map([
          ["done.ts", cover([1, 2])],
          ["changed.ts", cover([1, 0])],
          ["worst.ts", cover([0, 0, 1, 0])],
          ["types.ts", cover([])],
        ]),
        unknownFiles: new Map([["/elsewhere.ts", cover([1])]]),
      },
      changedLines: new Map([["changed.ts", new Set([1])]]),
    }),
  ).toEqual({
    files: [
      {
        path: "changed.ts",
        covered: 1,
        total: 2,
        uncovered: [[2, 2]],
        isChanged: true,
      },
      {
        path: "worst.ts",
        covered: 1,
        total: 4,
        uncovered: [
          [1, 2],
          [4, 4],
        ],
      },
      { path: "done.ts", covered: 2, total: 2, uncovered: [] },
    ],
    omitted: 1,
  });
});

test("counts every line of a file, and gives its first ranges", () => {
  const { files } = listCoveredFiles({
    coverage: {
      files: new Map([
        ["a.ts", cover(Array.from({ length: 100 }, (_, line) => line % 2))],
      ]),
      unknownFiles: new Map(),
    },
    changedLines: new Map(),
  });
  expect(files[0]).toMatchObject({ covered: 50, total: 100 });
  expect(files[0]?.uncovered).toHaveLength(30);
});

test("leaves out what does not fit in a request", () => {
  const directory = "directory/".repeat(30);
  const { files, omitted } = listCoveredFiles({
    coverage: {
      files: new Map(
        Array.from({ length: 1500 }, (_, index) => [
          `${directory}${index}.ts`,
          cover([1]),
        ]),
      ),
      unknownFiles: new Map(),
    },
    changedLines: new Map(),
  });
  expect(files.length).toBeGreaterThan(500);
  expect(JSON.stringify(files).length).toBeLessThanOrEqual(300_001);
  expect(files.length + omitted).toBe(1500);
});
