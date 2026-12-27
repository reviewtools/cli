import type {
  FailedTest,
  Metric,
  MetricReportInput,
  MetricUnit,
} from "@reviewtools/shared";
import { metricReportLimits } from "@reviewtools/shared";
import type { TestCase } from "./parseJunit.ts";

interface TestReport {
  metrics: Metric[];
  details?: MetricReportInput["details"];
}

const cut = (text: string, maxLength: number): string =>
  text.length > maxLength ? `${text.slice(0, maxLength - 1)}…` : text;

const listFailedTests = (tests: readonly TestCase[]): FailedTest[] =>
  tests.flatMap(({ name, result }) => {
    if (result.status !== "failed") return [];
    const { message } = result;
    return [
      {
        name: cut(name, metricReportLimits.nameLength),
        ...(message === undefined
          ? {}
          : { message: cut(message, metricReportLimits.failureLength) }),
      },
    ];
  });

const lower = (
  name: string,
  value: number,
  unit: MetricUnit = "count",
): Metric => ({ name, value, unit, better: "lower" });

export const buildTestReport = (tests: readonly TestCase[]): TestReport => {
  const failed = listFailedTests(tests);
  const skipped = tests.filter(({ result }) => result.status === "skipped");
  const duration = tests.reduce(
    (total, { milliseconds }) => total + milliseconds,
    0,
  );
  return {
    metrics: [
      { name: "Tests", value: tests.length, unit: "count", better: "higher" },
      { ...lower("Failed", failed.length), limits: { max: 0 } },
      lower("Skipped", skipped.length),
      lower("Duration", Math.round(duration), "milliseconds"),
    ],
    ...(failed.length > 0
      ? {
          details: {
            kind: "failed-tests",
            tests: failed.slice(0, metricReportLimits.failedTests),
          },
        }
      : {}),
  };
};
