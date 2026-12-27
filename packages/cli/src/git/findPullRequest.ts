import type { Git } from "./createGit.ts";
import type { PullRequestEvent } from "./pullRequestEvent.ts";
import { readPullRequest } from "./readPullRequest.ts";

interface FindPullRequestParams {
  git: Git;
  env: NodeJS.ProcessEnv;
  /** The number given to the command. */
  pullRequest: number | undefined;
  baseBranch: string;
}

/** The one given, about the commit checked out, or that of GitHub Actions. */
export const findPullRequest = ({
  git,
  env,
  pullRequest: number,
  baseBranch,
}: FindPullRequestParams): PullRequestEvent | undefined => {
  if (number === undefined) return readPullRequest(env);
  return {
    number,
    headCommit: git.run("rev-parse", "HEAD"),
    headBranch: git.run("branch", "--show-current") || "HEAD",
    baseBranch,
  };
};
