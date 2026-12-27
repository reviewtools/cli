import type {
  Metric,
  MetricDirection,
  MetricLimits,
  MetricUnit,
} from "@reviewtools/shared";
import {
  metricDirections,
  metricReportLimits,
  metricUnits,
} from "@reviewtools/shared";
import { CliError } from "../CliError.ts";

const metricFields = ["name", "value", "unit", "better", "limits"];
const limitKinds = ["min", "max", "maxDecrease", "maxIncrease"] as const;

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

const isAmount = (value: unknown): value is number =>
  typeof value === "number" && value >= 0 && value <= Number.MAX_SAFE_INTEGER;

const isUnit = (value: unknown): value is MetricUnit =>
  (metricUnits as readonly unknown[]).includes(value);

const isDirection = (value: unknown): value is MetricDirection =>
  (metricDirections as readonly unknown[]).includes(value);

const readLimits = (
  value: unknown,
  refuse: (problem: string) => never,
): MetricLimits => {
  if (!isRecord(value)) return refuse("limits must be an object");
  const limits: MetricLimits = {};
  for (const [kind, limit] of Object.entries(value)) {
    const known = limitKinds.find((name) => name === kind);
    if (!known) return refuse(`limits.${kind} is not a known field`);
    if (!isAmount(limit)) {
      return refuse(`limits.${kind} must be a number, zero or more`);
    }
    limits[known] = limit;
  }
  return limits;
};

const readMetric = (value: unknown, index: number): Metric => {
  const position = `Metric ${index + 1}`;
  if (!isRecord(value)) throw new CliError(`${position} must be an object`);
  const { name, value: amount, unit, better, limits } = value;
  const label = typeof name === "string" ? `${position} (${name})` : position;
  const refuse = (problem: string): never => {
    throw new CliError(`${label}: ${problem}`);
  };
  if (
    typeof name !== "string" ||
    name.trim() === "" ||
    name.length > metricReportLimits.nameLength
  ) {
    return refuse(
      `name must be a text of 1 to ${metricReportLimits.nameLength} characters`,
    );
  }
  if (!isAmount(amount)) return refuse("value must be a number, zero or more");
  if (!isUnit(unit)) {
    return refuse(`unit must be one of ${metricUnits.join(", ")}`);
  }
  if (!isDirection(better)) {
    return refuse(`better must be one of ${metricDirections.join(", ")}`);
  }
  const unknown = Object.keys(value).find(
    (field) => !metricFields.includes(field),
  );
  if (unknown !== undefined) return refuse(`${unknown} is not a known field`);
  return {
    name,
    value: amount,
    unit,
    better,
    ...(limits === undefined ? {} : { limits: readLimits(limits, refuse) }),
  };
};

/** Of a JSON file, an array of metrics. Throws what is wrong, and where. */
export const readMetrics = (json: string): Metric[] => {
  let value: unknown;
  try {
    value = JSON.parse(json);
  } catch (error) {
    throw new CliError(`Not valid JSON: ${(error as Error).message}`, {
      cause: error,
    });
  }
  if (!Array.isArray(value) || value.length === 0) {
    throw new CliError("The file must hold an array of one metric or more");
  }
  if (value.length > metricReportLimits.metrics) {
    throw new CliError(
      `The file holds ${value.length} metrics, over the limit of ${metricReportLimits.metrics}`,
    );
  }
  const metrics = (value as unknown[]).map(readMetric);
  const names = new Set<string>();
  for (const { name } of metrics) {
    if (names.has(name)) throw new CliError(`${name} is there twice`);
    names.add(name);
  }
  return metrics;
};
