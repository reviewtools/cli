import { createHash } from "node:crypto";
import type { ApiExport } from "@reviewtools/shared";
import { metricReportLimits } from "@reviewtools/shared";
import { CliError } from "../CliError.ts";
import { cutPath } from "../files/cutPath.ts";

/** Of the 240 kB a report may take, what its metrics and commits leave. */
const maxBytes = 200_000;

/** The digest is of the whole: a change past the cut still shows. */
const cutSignature = (signature: string, maxLength: number): string => {
  if (signature.length <= maxLength) return signature;
  const digest = createHash("sha256").update(signature).digest("hex");
  const end = `… sha256:${digest.slice(0, 12)}`;
  return `${signature.slice(0, maxLength - end.length)}${end}`;
};

/**
 * Cuts the long signatures, and more of them when all do not fit. By fixed steps:
 * a cut that followed the size of the report would move with each change, and
 * show every long signature as changed.
 */
export const limitExports = (exports: readonly ApiExport[]): ApiExport[] => {
  const {
    exports: maxExports,
    nameLength,
    signatureLength,
  } = metricReportLimits;
  if (exports.length > maxExports) {
    throw new CliError(
      `${exports.length} exports, over the limit of ${maxExports}: give fewer entries, or send them apart, each with its own --project`,
    );
  }
  for (const divisor of [1, 2, 4, 8]) {
    const limited = exports.map(({ name, signature }) => ({
      name: cutPath(name, nameLength),
      signature: cutSignature(signature, signatureLength / divisor),
    }));
    if (Buffer.byteLength(JSON.stringify(limited)) <= maxBytes) return limited;
  }
  throw new CliError(
    "The names of the exports are too long for one report: give fewer entries, or send them apart, each with its own --project",
  );
};
