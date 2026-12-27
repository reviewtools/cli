import { expect, test } from "vitest";
import type { MeasuredFile } from "./buildSizeMetrics.ts";
import { buildSizeMetrics } from "./buildSizeMetrics.ts";

const build = (files: MeasuredFile[]): [name: string, value: number][] =>
  buildSizeMetrics({
    files,
    totalName: "Total",
    isTotalOnly: false,
    limits: {},
  }).map(({ name, value }) => [name, value]);

test("the total comes first, then the files by size", () => {
  expect(
    build([
      { path: "dist/a.css", size: 10 },
      { path: "dist/b.js", size: 30 },
    ]),
  ).toEqual([
    ["Total", 40],
    ["dist/b.js", 30],
    ["dist/a.css", 10],
  ]);
});

test("files that share a name without their hash are added up", () => {
  expect(
    build([
      { path: "chunk-3fa9c1d2.js", size: 10 },
      { path: "chunk-4eb8d2c3.js", size: 30 },
    ]),
  ).toEqual([
    ["Total", 40],
    ["chunk-[hash].js", 40],
  ]);
});

test("the smallest files are summed when there are too many", () => {
  const metrics = build(
    Array.from({ length: 300 }, (_, index) => ({
      path: `file-${index}.js`,
      size: index + 1,
    })),
  );
  expect(metrics).toHaveLength(200);
  expect(metrics.slice(0, 2)).toEqual([
    ["Total", 45_150],
    ["file-299.js", 300],
  ]);
  expect(metrics.at(-1)).toEqual(["Other files", (102 * 103) / 2]);
});

test("names are unique, and cut from their start", () => {
  const names = build([
    { path: "Total", size: 1 },
    { path: `${"directory/".repeat(30)}index.js`, size: 2 },
  ]).map(([name]) => name);
  expect(names).toEqual([
    "Total",
    expect.stringMatching(/^….*\/index\.js$/),
    "./Total",
  ]);
  expect(names[1]).toHaveLength(200);
});
