import type { Metric } from "@reviewtools/shared";
import { metricReportLimits } from "@reviewtools/shared";
import { cutPath } from "../../files/cutPath.ts";
import { sum } from "../buildSizeMetrics.ts";
import { notMappedName } from "./measureModules.ts";

const maxModules = 100;
const othersName = "(others)";
const modulesGroup = "Modules";
/** For a module that has the name of a file. */
const suffix = " (module)";
const maxNameLength = metricReportLimits.nameLength - suffix.length;

const toMetric = ([name, value]: [name: string, value: number]): Metric => ({
  name: cutPath(name, maxNameLength),
  value,
  unit: "bytes",
  better: "lower",
  group: modulesGroup,
});

/** The largest first, then the sum of the others and what comes from none. */
export const buildModuleMetrics = (
  sizes: ReadonlyMap<string, number>,
): Metric[] => {
  const modules = [...sizes]
    .filter(([name, size]) => name !== notMappedName && size > 0)
    .toSorted(([a, sizeA], [b, sizeB]) => sizeB - sizeA || (a < b ? -1 : 1));
  const others = modules.slice(maxModules).map(([, size]) => size);
  const rest: [name: string, value: number][] = [
    [othersName, sum(others)],
    [notMappedName, sizes.get(notMappedName) ?? 0],
  ];
  return [
    ...modules.slice(0, maxModules),
    ...rest.filter(([, size]) => size > 0),
  ].map(toMetric);
};

/** After the others, without two metrics of the same name. */
export const addModuleMetrics = (
  metrics: readonly Metric[],
  modules: readonly Metric[],
): Metric[] => {
  const names = new Set(metrics.map(({ name }) => name));
  return [
    ...metrics,
    ...modules.map((module) =>
      names.has(module.name)
        ? { ...module, name: `${module.name}${suffix}` }
        : module,
    ),
  ];
};
