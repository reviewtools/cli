import { basename, dirname } from "node:path";
import type {
  DependencyChanges,
  Metric,
  PackageVersion,
} from "@reviewtools/shared";
import { metricReportLimits } from "@reviewtools/shared";
import { CliError } from "../CliError.ts";
import type { RunContext } from "../report/createMetricReporter.ts";
import { createMetricReporter } from "../report/createMetricReporter.ts";
import type { FoundVulnerability } from "./auditPackages.ts";
import { auditPackages } from "./auditPackages.ts";
import { comparePackages } from "./comparePackages.ts";
import { findLockfile } from "./findLockfile.ts";
import { limitChanges } from "./limitChanges.ts";
import type { DependenciesCommand } from "./parseDependencies.ts";
import { readInstalledPackages } from "./readInstalledPackages.ts";
import { readLockedPackages } from "./readLockedPackages.ts";

const countDuplicated = (packages: readonly PackageVersion[]): number =>
  Map.groupBy(packages, ({ name }) => name)
    .values()
    .filter((versions) => versions.length > 1)
    .toArray().length;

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
      .map(({ id, ...vulnerability }) => vulnerability),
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
  // In GitHub Actions, the files are those of a merge: what others changed on the
  // base branch since would show as a change of the pull request.
  const head = readLockedPackages({ lockfile, commit: commit.commit });
  if (!head) {
    throw new CliError(
      `${basename(lockfile)} is not in the commit ${commit.commit.slice(0, 7)}: commit it first`,
    );
  }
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
    count("Duplicated packages", countDuplicated(head), "lower", maxDuplicates),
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
  await send({ metrics, ...(details ? { details } : {}) });
};
