import { expect, test } from "vitest";
import { buildTestReport } from "./buildTestReport.ts";
import type { TestCase } from "./parseJunit.ts";

const fail = (name: string, message?: string): TestCase => ({
  name,
  milliseconds: 0.4,
  result: { status: "failed", message },
});

test("no test may fail", () => {
  const { metrics, details } = buildTestReport([
    { name: "a", milliseconds: 1.2, result: { status: "passed" } },
    { name: "b", milliseconds: 0, result: { status: "skipped" } },
    fail("c"),
  ]);
  expect(metrics).toEqual([
    { name: "Tests", value: 3, unit: "count", better: "higher" },
    {
      name: "Failed",
      value: 1,
      unit: "count",
      better: "lower",
      limits: { max: 0 },
    },
    { name: "Skipped", value: 1, unit: "count", better: "lower" },
    { name: "Duration", value: 2, unit: "milliseconds", better: "lower" },
  ]);
  expect(details).toEqual({ kind: "failed-tests", tests: [{ name: "c" }] });
});

test("without a failure, there is nothing to look at", () => {
  expect(buildTestReport([])).not.toHaveProperty("details");
});

test("counts every failure, and lists those that fit", () => {
  const { metrics, details } = buildTestReport(
    Array.from({ length: 60 }, () => fail("n".repeat(300), "m".repeat(600))),
  );
  expect(metrics[1]?.value).toBe(60);
  if (details?.kind !== "failed-tests") throw new Error("No details");
  expect(details.tests).toHaveLength(50);
  expect(details.tests[0]).toEqual({
    name: `${"n".repeat(199)}…`,
    message: `${"m".repeat(499)}…`,
  });
});
