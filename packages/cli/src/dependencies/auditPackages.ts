import type {
  PackageVersion,
  Severity,
  Vulnerability,
} from "@reviewtools/shared";
import { metricReportLimits } from "@reviewtools/shared";
import { CliError } from "../CliError.ts";

const auditUrl = "https://registry.npmjs.org/-/npm/v1/security/advisories/bulk";
const requestTimeoutMs = 60_000;

/** The worst first. */
const severities: readonly Severity[] = ["critical", "high", "moderate", "low"];

export interface FoundVulnerability extends Vulnerability {
  /** Of the advisory: it may be about several versions. */
  id: number | string;
}

interface Advisory {
  id: number | string;
  url?: unknown;
  title?: unknown;
  severity?: unknown;
}

const toVulnerability = (
  { name, version }: PackageVersion,
  { id, url, title, severity }: Advisory,
): FoundVulnerability => ({
  id,
  name,
  version,
  severity: severities.find((known) => known === severity) ?? "low",
  title: String(title ?? id).slice(0, metricReportLimits.nameLength),
  ...(typeof url === "string" &&
  url.startsWith("https://") &&
  url.length <= metricReportLimits.pathLength
    ? { url }
    : {}),
});

const requestAdvisories = async (
  packages: readonly PackageVersion[],
): Promise<Record<string, Advisory[]>> => {
  let reason: string;
  try {
    const response = await fetch(auditUrl, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(
        Object.fromEntries(
          packages.map(({ name, version }) => [name, [version]]),
        ),
      ),
      redirect: "error",
      signal: AbortSignal.timeout(requestTimeoutMs),
    });
    if (response.ok) {
      return (await response.json()) as Record<string, Advisory[]>;
    }
    reason = `status ${response.status}`;
  } catch {
    reason = "no answer";
  }
  throw new CliError(
    `npm did not audit the packages (${reason}): try again, or leave --audit out`,
  );
};

/**
 * What npm knows of these versions. It answers for a name, not for a version: a
 * request never holds two versions of the same package, so that there is no
 * range to read.
 */
export const auditPackages = async (
  packages: readonly PackageVersion[],
): Promise<FoundVulnerability[]> => {
  const rounds: PackageVersion[][] = [];
  const counts = new Map<string, number>();
  for (const candidate of packages) {
    // A git repository or a url is not on npm, and is nobody's business.
    if (!/^\d+\.\d+\.\d+(?:[-+][\w.+-]+)?$/.test(candidate.version)) continue;
    const round = counts.get(candidate.name) ?? 0;
    counts.set(candidate.name, round + 1);
    (rounds[round] ??= []).push(candidate);
  }
  const vulnerabilities: FoundVulnerability[] = [];
  for (const round of rounds) {
    const advisories = await requestAdvisories(round);
    for (const audited of round) {
      const found = Object.hasOwn(advisories, audited.name)
        ? advisories[audited.name]!
        : [];
      vulnerabilities.push(
        ...found.map((advisory) => toVulnerability(audited, advisory)),
      );
    }
  }
  return vulnerabilities.toSorted(
    (a, b) =>
      severities.indexOf(a.severity) - severities.indexOf(b.severity) ||
      (a.name === b.name ? 0 : a.name < b.name ? -1 : 1),
  );
};
