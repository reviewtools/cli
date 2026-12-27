import { CliError } from "../CliError.ts";
import type { Git } from "./createGit.ts";

/** The last commit of a branch: as fetched first, a local one may be late. */
export const findBranch = (git: Git, branch: string): string => {
  const commit =
    git.tryRun("rev-parse", "--verify", "--quiet", `origin/${branch}`) ??
    git.tryRun("rev-parse", "--verify", "--quiet", branch);
  if (!commit) throw new CliError(`No branch ${branch} to compare with`);
  return commit;
};
