import type { CommitInput } from "@reviewtools/shared";
import { reportLimits } from "@reviewtools/shared";
import { CliError } from "../CliError.ts";
import { createGit } from "./createGit.ts";
import { findBranch } from "./findBranch.ts";
import { findMergedBase } from "./findMergedBase.ts";
import { findPullRequest } from "./findPullRequest.ts";

interface ReadCommitParams {
  cwd: string;
  env: NodeJS.ProcessEnv;
  /** The branch pull requests are merged into. */
  baseBranch: string;
  pullRequest?: number | undefined;
}

/** What the report is about, and the commits its base may come from. */
export const readCommit = ({
  cwd,
  env,
  baseBranch: defaultBaseBranch,
  pullRequest: number,
}: ReadCommitParams): CommitInput => {
  const git = createGit(cwd);

  if (git.tryRun("rev-parse", "--is-shallow-repository") !== "false") {
    throw new CliError(
      "The history of the repository is needed to find what to compare with. In GitHub Actions, give actions/checkout `fetch-depth: 0`.",
    );
  }
  // A CI often writes files of its own; on a machine, the report would show
  // something its commit does not hold.
  if (
    !env.CI &&
    git.run("status", "--porcelain", "--untracked-files=no") !== ""
  ) {
    throw new CliError("Commit your changes first: a report is of a commit.");
  }

  const pullRequest = findPullRequest({
    git,
    env,
    pullRequest: number,
    baseBranch: defaultBaseBranch,
  });
  const commit = pullRequest?.headCommit ?? git.run("rev-parse", "HEAD");
  const branch =
    pullRequest?.headBranch ??
    (env.GITHUB_REF_NAME || git.run("branch", "--show-current") || "HEAD");
  const baseBranch = pullRequest?.baseBranch ?? defaultBaseBranch;
  const base =
    findMergedBase(git, pullRequest) ??
    git.tryRun("merge-base", findBranch(git, baseBranch), commit);
  const ancestors = base
    ? git
        .run(
          "rev-list",
          "--first-parent",
          `--max-count=${reportLimits.ancestors + 1}`,
          base,
        )
        .split("\n")
        // On the base branch itself, the commit is its own base.
        .filter((ancestor) => ancestor !== commit)
        .slice(0, reportLimits.ancestors)
    : [];
  return {
    commit,
    branch,
    ...(pullRequest ? { pullRequest: pullRequest.number } : {}),
    ancestors,
  };
};
