import type { Git } from "./createGit.ts";
import { findBranch } from "./findBranch.ts";
import type { ChangedLines } from "./parseDiff.ts";
import { parseDiff } from "./parseDiff.ts";
import { findPullRequest } from "./findPullRequest.ts";

interface ReadChangedLinesParams {
  git: Git;
  env: NodeJS.ProcessEnv;
  baseBranch: string;
  pullRequest?: number | undefined;
}

/** Whatever the configuration of git, the same output. */
const diffOptions = [
  "--unified=0",
  "--inter-hunk-context=0",
  "--no-color",
  "--no-ext-diff",
  "--no-textconv",
  "--no-renames",
  "--no-relative",
  "--src-prefix=a/",
  "--dst-prefix=b/",
];

/**
 * What the branch or the pull request changed, numbered as in the files that
 * were tested. GitHub Actions tests a merge of the pull request: its first
 * parent is the base branch as it was then.
 */
export const readChangedLines = ({
  git,
  env,
  baseBranch,
  pullRequest: number,
}: ReadChangedLinesParams): ChangedLines => {
  const pullRequest = findPullRequest({
    git,
    env,
    pullRequest: number,
    baseBranch,
  });
  const isMerge =
    pullRequest !== undefined &&
    git.tryRun("rev-parse", "--verify", "--quiet", "HEAD^2") ===
      pullRequest.headCommit;
  const from = isMerge
    ? "HEAD^1"
    : git.tryRun(
        "merge-base",
        findBranch(git, pullRequest?.baseBranch ?? baseBranch),
        "HEAD",
      );
  if (from === undefined) return new Map();
  return parseDiff(
    git.run(
      "-c",
      "core.quotePath=false",
      "diff",
      ...diffOptions,
      from,
      "HEAD",
      "--",
    ),
  );
};
