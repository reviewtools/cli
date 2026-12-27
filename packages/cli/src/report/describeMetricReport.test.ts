import type {
  ExceededLimit,
  Metric,
  MetricComparison,
} from "@reviewtools/shared";
import { expect, test } from "vitest";
import { compareForTests } from "../testing/compareForTests.ts";
import { describeMetricReport } from "./describeMetricReport.ts";

const size = (name: string, value: number, limits = {}): Metric => ({
  name,
  value,
  unit: "bytes",
  better: "lower",
  limits,
});

const compare = (base: Metric[], head: Metric[]): MetricComparison =>
  compareForTests({ base, head });

test("the first metric is always there, the others when they moved", () => {
  expect(
    describeMetricReport(
      compare(
        [size("Total", 312_400), size("a.js", 100), size("b.js", 100)],
        [size("Total", 312_400), size("a.js", 100), size("b.js", 90)],
      ),
    ),
  ).toEqual(["Total: 312.4 kB", "b.js: 90 B (-10 B)"]);
});

test("says which limits are passed", () => {
  const describe = (
    metric: Metric,
    base: number | null,
    exceeded: ExceededLimit[],
  ): string[] =>
    describeMetricReport({
      metrics: [{ ...metric, base, exceeded }],
      removed: [],
    });
  expect(
    describe(size("Total", 312_400), null, [{ kind: "max", limit: 300_000 }]),
  ).toEqual(["Total: 312.4 kB, over the limit of 300 kB"]);
  expect(
    describe(size("a.js", 2000), 1000, [
      { kind: "max", limit: 1500 },
      { kind: "maxIncrease", limit: 500 },
    ]),
  ).toEqual([
    "a.js: 2 kB (+1 kB), over the limit of 1.5 kB, an increase over the limit of 500 B",
  ]);
  expect(
    describe({ ...size("Lines", 79.5), unit: "percent" }, null, [
      { kind: "min", limit: 80 },
    ]),
  ).toEqual(["Lines: 79.5%, under the limit of 80%"]);
});

test("prints 20 lines at most", () => {
  const names = Array.from({ length: 30 }, (_, index) => `${index}.js`);
  const lines = describeMetricReport(
    compare(
      names.map((name) => size(name, 1)),
      names.map((name) => size(name, 2)),
    ),
  );
  expect(lines).toHaveLength(20);
  expect(lines.at(-1)).toBe("And 11 more");
});
