import { expect, test } from "vitest";
import { readMetrics } from "./readMetrics.ts";

const metric = { name: "Routes", value: 12, unit: "count", better: "neutral" };

test("reads an array of metrics", () => {
  const metrics = [metric, { ...metric, name: "Pages", limits: { max: 20 } }];
  expect(readMetrics(JSON.stringify(metrics))).toEqual(metrics);
});

test.each([
  [{}, "The file must hold an array of one metric or more"],
  [[], "The file must hold an array of one metric or more"],
  [[metric, 12], "Metric 2 must be an object"],
  [
    [{ ...metric, name: "" }],
    "Metric 1 (): name must be a text of 1 to 200 characters",
  ],
  [[{ value: 12 }], "Metric 1: name must be a text of 1 to 200 characters"],
  [
    [{ ...metric, value: "12" }],
    "Metric 1 (Routes): value must be a number, zero or more",
  ],
  [
    [{ ...metric, unit: "kB" }],
    "Metric 1 (Routes): unit must be one of bytes, count, milliseconds, percent",
  ],
  [
    [{ ...metric, better: "less" }],
    "Metric 1 (Routes): better must be one of higher, lower, neutral",
  ],
  [[{ ...metric, max: 1 }], "Metric 1 (Routes): max is not a known field"],
  [[{ ...metric, limits: 1 }], "Metric 1 (Routes): limits must be an object"],
  [
    [{ ...metric, limits: { most: 1 } }],
    "Metric 1 (Routes): limits.most is not a known field",
  ],
  [
    [{ ...metric, limits: { max: -1 } }],
    "Metric 1 (Routes): limits.max must be a number, zero or more",
  ],
  [[metric, metric], "Routes is there twice"],
  [
    Array.from({ length: 201 }, (_, index) => ({
      ...metric,
      name: `${index}`,
    })),
    "The file holds 201 metrics, over the limit of 200",
  ],
])("says what is wrong, case %#", (value, error) => {
  expect(() => readMetrics(JSON.stringify(value))).toThrow(error);
});

test("says that it is not JSON", () => {
  expect(() => readMetrics("[")).toThrow("Not valid JSON");
});
