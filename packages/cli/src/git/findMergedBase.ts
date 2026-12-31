import type { Git } from "./createGit.ts";
import type { PullRequestEvent } from "./pullRequestEvent.ts";

/**
 * GitHub Actions tests a merge of the pull request, whose first parent is the
 * base branch as it was then: what others merged there since the pull request
 * left it is in the files too. Undefined when what is checked out is not one.
 */
export const findMergedBase = (
  git: Git,
  pullRequest: PullRequestEvent | undefined,
): string | undefined =>
  pullRequest !== undefined &&
  git.tryRun("rev-parse", "--verify", "--quiet", "HEAD^2") ===
    pullRequest.headCommit
    ? git.run("rev-parse", "--verify", "--quiet", "HEAD^1")
    : undefined;
