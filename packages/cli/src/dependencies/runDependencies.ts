import { basename, dirname } from "node:path";
import type {
  DependencyChanges,
  Metric,
  PackageVersion,
  Vulnerability,
} from "@reviewtools/shared";
import { metricReportLimits } from "@reviewtools/shared";
import { CliError } from "../CliError.ts";
import { createGit } from "../git/createGit.ts";
import type { RunContext } from "../report/createMetricReporter.ts";
import { createMetricReporter } from "../report/createMetricReporter.ts";
import type { FoundVulnerability } from "./auditPackages.ts";
import { auditPackages } from "./auditPackages.ts";
import { comparePackages, listDuplicated } from "./comparePackages.ts";
import { findLockfile } from "./findLockfile.ts";
import { limitChanges } from "./limitChanges.ts";
import { limitLockedPackages } from "./limitLockedPackages.ts";
import type { DependenciesCommand } from "./parseDependencies.ts";
import { readInstalledPackages } from "./readInstalledPackages.ts";
import { readLockedPackages } from "./readLockedPackages.ts";

/** The id is of no use once they are counted. */
const withoutId = ({
  id,
  ...vulnerability
}: FoundVulnerability): Vulnerability => vulnerability;

interface ListChangesParams {
  lockfile: string;
  base: readonly PackageVersion[];
  head: readonly PackageVersion[];
  /** Of the head. */
  vulnerabilities: readonly FoundVulnerability[];
}

/** Undefined when the lockfile installs the same packages. */
const listChanges = async ({
  lockfile,
  base,
  head,
  vulnerabilities,
}: ListChangesParams): Promise<DependencyChanges | undefined> => {
  const { added, removed, changed, duplicated } = comparePackages(base, head);
  if (added.length + removed.length + changed.length === 0) return undefined;
  const newKeys = new Set([
    ...added.map(({ name, version }) => `${name}@${version}`),
    ...changed.map(({ name, to }) => `${name}@${to}`),
  ]);
  // Only those that are sent: the others need not be measured.
  const kept = metricReportLimits.packages;
  const installed = await readInstalledPackages({
    directory: dirname(lockfile),
    packages: added.slice(0, kept),
  });
  return limitChanges({
    added: [...installed, ...added.slice(kept)],
    removed,
    changed,
    duplicated,
    vulnerabilities: vulnerabilities
      .filter(({ name, version }) => newKeys.has(`${name}@${version}`))
      .map(withoutId),
  });
};

export const runDependencies = async ({
  cwd,
  env,
  project,
  baseBranch,
  pullRequest,
  lockfile: givenLockfile,
  isAudited,
  maxPackages,
  maxDuplicates,
}: DependenciesCommand & RunContext): Promise<void> => {
  const { commit, send } = createMetricReporter({
    cwd,
    env,
    tool: "dependencies",
    project,
    baseBranch,
    pullRequest,
  });
  const lockfile = findLockfile({ cwd, lockfile: givenLockfile });
  // Not the commit of the report: in GitHub Actions a merge is measured, and
  // compared with the base branch it was made with.
  const head = readLockedPackages({
    lockfile,
    commit: createGit(cwd).run("rev-parse", "HEAD"),
  });
  if (!head) {
    throw new CliError(
      `${basename(lockfile)} is not in the commit ${commit.commit.slice(0, 7)}: commit it first`,
    );
  }
  const duplicated = listDuplicated(head);
  const vulnerabilities = isAudited ? await auditPackages(head) : [];

  const count = (
    name: string,
    value: number,
    better: Metric["better"],
    max?: number,
  ): Metric => ({
    name,
    value,
    unit: "count",
    better,
    ...(max === undefined ? {} : { limits: { max } }),
  });
  const metrics = [
    count("Packages", head.length, "neutral", maxPackages),
    count("Duplicated packages", duplicated.length, "lower", maxDuplicates),
  ];
  if (isAudited) {
    const advisories = new Set(
      vulnerabilities.map(({ name, id }) => `${name}/${id}`),
    );
    metrics.push(count("Vulnerabilities", advisories.size, "lower"));
  }

  const [baseCommit] = commit.ancestors;
  const base =
    commit.pullRequest === undefined || baseCommit === undefined
      ? undefined
      : readLockedPackages({ lockfile, commit: baseCommit });
  const details =
    base && (await listChanges({ lockfile, base, head, vulnerabilities }));
  const packages = limitLockedPackages(
    {
      duplicated,
      ...(isAudited ? { vulnerabilities: vulnerabilities.map(withoutId) } : {}),
    },
    details,
  );
  await send({ metrics, packages, ...(details ? { details } : {}) });
};
