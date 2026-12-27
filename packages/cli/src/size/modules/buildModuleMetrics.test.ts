import { expect, test } from "vitest";
import { addModuleMetrics, buildModuleMetrics } from "./buildModuleMetrics.ts";

const build = (sizes: Record<string, number>): [string, number][] =>
  buildModuleMetrics(new Map(Object.entries(sizes))).map(({ name, value }) => [
    name,
    value,
  ]);

test("the largest first, and at last what comes from no source", () => {
  expect(build({ "(not mapped)": 50, "src/": 10, react: 30, tiny: 0 })).toEqual(
    [
      ["react", 30],
      ["src/", 10],
      ["(not mapped)", 50],
    ],
  );
});

test("keeps the 100 largest, and sums the others", () => {
  const metrics = build(
    Object.fromEntries(
      Array.from({ length: 110 }, (_, index) => [
        `package-${index}`,
        index + 1,
      ]),
    ),
  );
  expect(metrics).toHaveLength(101);
  expect(metrics[0]).toEqual(["package-109", 110]);
  expect(metrics.at(-1)).toEqual(["(others)", 55]);
});

test("a module never has the name of a file", () => {
  const modules = buildModuleMetrics(new Map([["app", 10]]));
  const file = { ...modules[0]!, group: undefined };
  expect(
    addModuleMetrics([file], modules).map(({ name, group }) => [name, group]),
  ).toEqual([
    ["app", undefined],
    ["app (module)", "Modules"],
  ]);
});
