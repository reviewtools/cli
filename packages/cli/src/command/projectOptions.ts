import { isProjectName } from "@reviewtools/shared";
import { parsePullRequest } from "./parsePullRequest.ts";

export interface ProjectCommand {
  project: string;
  /** The branch pull requests are merged into. */
  baseBranch: string;
  /** Given outside GitHub Actions, which says it by itself. */
  pullRequest: number | undefined;
}

export const projectOptions = {
  project: { type: "string" },
  "base-branch": { type: "string", default: "main" },
  "pull-request": { type: "string" },
} as const;

export const projectUsage = `  --project <name>
    What is measured: a name of your own, as website or @scope/ui.
  --base-branch <branch>
    What to compare with: that of the pull request in GitHub Actions, main
    elsewhere.
  --pull-request <number>
    That of the GitHub Actions run by default. Elsewhere, the last commit of the
    current branch must be pushed to it.`;

/** Of the commands whose numbers can be too much worse than the base. */
export const reviewOptions = {
  "no-review": { type: "boolean", default: false },
} as const;

export const reviewUsage = `  --no-review
    Asks no one to accept what got worse in a pull request: it only informs.`;

interface ProjectValues {
  project?: string;
  "base-branch": string;
  "pull-request"?: string;
}

export const parseProject = ({
  project,
  "base-branch": baseBranch,
  "pull-request": pullRequest,
}: ProjectValues): ProjectCommand => {
  if (!isProjectName(project)) {
    throw new TypeError("--project must be a name, as ui or @scope/ui");
  }
  return {
    project,
    baseBranch,
    pullRequest: parsePullRequest(pullRequest),
  };
};
