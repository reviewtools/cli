import { metricReportLimits } from "@reviewtools/shared";

/** Undefined when the option is not given. */
export const parseAmount = (
  option: string,
  value: string | undefined,
): number | undefined => {
  if (value === undefined) return undefined;
  const amount = Number(value);
  if (!/^\d+(?:\.\d+)?$/.test(value) || amount > Number.MAX_SAFE_INTEGER) {
    throw new TypeError(`${option} must be a number, zero or more`);
  }
  return amount;
};

export const parsePercent = (
  option: string,
  value: string | undefined,
): number | undefined => {
  if (value === undefined) return undefined;
  const percent = Number(value);
  if (!/^\d+(?:\.\d+)?$/.test(value) || percent > 100) {
    throw new TypeError(`${option} must be a number from 0 to 100`);
  }
  return percent;
};

export const parseMetricName = (value: string): string => {
  if (value.trim() === "" || value.length > metricReportLimits.nameLength) {
    throw new TypeError(
      `--name must have 1 to ${metricReportLimits.nameLength} characters`,
    );
  }
  return value;
};

export const parsePatterns = (positionals: string[]): string[] => {
  if (positionals.length === 0) {
    throw new TypeError("Give at least one path or glob");
  }
  return positionals;
};
