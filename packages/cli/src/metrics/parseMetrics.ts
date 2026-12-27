import { parseArgs } from "node:util";
import type { Metric, MetricDirection, MetricUnit } from "@reviewtools/shared";
import { metricDirections, metricUnits } from "@reviewtools/shared";
import type { CommandDefinition } from "../command/CommandDefinition.ts";
import { environmentUsage } from "../command/environmentUsage.ts";
import { parseAmount, parseMetricName } from "../command/parseValues.ts";
import type { ProjectCommand } from "../command/projectOptions.ts";
import {
  parseProject,
  projectOptions,
  projectUsage,
  reviewOptions,
  reviewUsage,
} from "../command/projectOptions.ts";

export type MetricSource =
  | { kind: "file"; path: string }
  | { kind: "metric"; metric: Metric };

export interface MetricsCommand extends ProjectCommand {
  name: "metrics";
  source: MetricSource;
  skipsReview: boolean;
}

const metricOptions = {
  name: { type: "string" },
  value: { type: "string" },
  unit: { type: "string" },
  better: { type: "string" },
  max: { type: "string" },
  min: { type: "string" },
  "max-increase": { type: "string" },
  "max-decrease": { type: "string" },
} as const;

type MetricValues = Partial<Record<keyof typeof metricOptions, string>>;

const parseUnit = (value: string): MetricUnit => {
  const unit = metricUnits.find((candidate) => candidate === value);
  if (!unit) {
    throw new TypeError(`--unit must be one of ${metricUnits.join(", ")}`);
  }
  return unit;
};

const parseDirection = (value: string): MetricDirection => {
  const better = metricDirections.find((candidate) => candidate === value);
  if (!better) {
    throw new TypeError(
      `--better must be one of ${metricDirections.join(", ")}`,
    );
  }
  return better;
};

const parseMetric = (values: MetricValues): Metric => {
  const value = parseAmount("--value", values.value);
  if (values.name === undefined || value === undefined) {
    throw new TypeError("Give either --file, or --name and --value");
  }
  return {
    name: parseMetricName(values.name),
    value,
    unit: parseUnit(values.unit ?? "count"),
    better: parseDirection(values.better ?? "neutral"),
    limits: {
      min: parseAmount("--min", values.min),
      max: parseAmount("--max", values.max),
      maxDecrease: parseAmount("--max-decrease", values["max-decrease"]),
      maxIncrease: parseAmount("--max-increase", values["max-increase"]),
    },
  };
};

const parseSource = (
  file: string | undefined,
  values: MetricValues,
): MetricSource => {
  if (file === undefined)
    return { kind: "metric", metric: parseMetric(values) };
  const other = Object.keys(metricOptions).find((name) => name in values);
  if (other) throw new TypeError(`--${other} does not go with --file`);
  return { kind: "file", path: file };
};

export const metricsDefinition: CommandDefinition<MetricsCommand> = {
  summary: "Sends any number you measure",
  usage: `Usage: reviewtools metrics --project <name> --name <name> --value <number> [options]
       reviewtools metrics --project <name> --file <metrics.json>

Sends one metric, or those of a file.

Options:
${projectUsage}
  --unit <${metricUnits.join("|")}>
    count by default.
  --better <${metricDirections.join("|")}>
    Which way is an improvement: neutral by default.
  --min <number>, --max <number>
    The least and the most allowed.
  --max-increase <number>, --max-decrease <number>
    How far from the base it may be, before someone has to accept it in the pull
    request.
${reviewUsage}
  --file <metrics.json>
    An array of metrics: [{"name": "Routes", "value": 12, "unit": "count",
    "better": "neutral", "limits": {"max": 20}}]. The limits are min, max,
    maxIncrease and maxDecrease, all optional.

${environmentUsage}`,
  parse: (args) => {
    const { values } = parseArgs({
      args,
      options: {
        ...projectOptions,
        ...reviewOptions,
        ...metricOptions,
        file: { type: "string" },
      },
    });
    const {
      file,
      project,
      "base-branch": baseBranch,
      "pull-request": pullRequest,
      "no-review": skipsReview,
      ...metric
    } = values;
    return {
      name: "metrics",
      ...parseProject({
        project,
        "base-branch": baseBranch,
        "pull-request": pullRequest,
      }),
      source: parseSource(file, metric),
      skipsReview,
    };
  },
};
