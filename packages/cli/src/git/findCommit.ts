import { CliError } from "../CliError.ts";
import { createGit } from "./createGit.ts";
import { readPullRequest } from "./readPullRequest.ts";

interface FindCommitParams {
  cwd: string;
  env: NodeJS.ProcessEnv;
  /** The one given to the command, or its first digits. */
  commit: string | undefined;
}

/**
 * The one given, the last one of the pull request in GitHub Actions, or the
 * current one. A whole one is taken as is when the clone does not have it.
 */
export const findCommit = ({
  cwd,
  env,
  commit: given,
}: FindCommitParams): string => {
  const wanted = given ?? readPullRequest(env)?.headCommit ?? "HEAD";
  const commit = createGit(cwd).tryRun(
    "rev-parse",
    "--verify",
    "--quiet",
    `${wanted}^{commit}`,
  );
  if (commit) return commit;
  if (wanted.length === 40) return wanted.toLowerCase();
  throw new CliError(
    given === undefined
      ? "No commit here: give one with --commit"
      : `No commit ${given} here: give its 40 digits`,
  );
};
