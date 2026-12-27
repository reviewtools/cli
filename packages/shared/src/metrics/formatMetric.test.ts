import { expect, test } from "vitest";
import { formatMetricChange, formatMetricValue } from "./formatMetric.ts";

test.each([
  [0, "bytes", "0 B"],
  [999, "bytes", "999 B"],
  [1250, "bytes", "1.25 kB"],
  [312_440, "bytes", "312.4 kB"],
  [84.256, "percent", "84.26%"],
  [12_345, "count", "12,345"],
  [850, "milliseconds", "850 ms"],
  [4200, "milliseconds", "4.2 s"],
  [80_000, "milliseconds", "1 min 20 s"],
] as const)("%d %s is %s", (value, unit, expected) => {
  expect(formatMetricValue(value, unit)).toBe(expected);
});

test("a change carries its sign", () => {
  expect(formatMetricChange(1200, "bytes")).toBe("+1.2 kB");
  expect(formatMetricChange(-0.5, "percent")).toBe("-0.5%");
  expect(formatMetricChange(0.001, "percent")).toBe("no change");
});
