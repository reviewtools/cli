import { readFileSync } from "node:fs";
import type { PullRequestEvent } from "./pullRequestEvent.ts";
import { parsePullRequestEvent } from "./pullRequestEvent.ts";

/** The one GitHub Actions runs for. */
export const readPullRequest = (
  env: NodeJS.ProcessEnv,
): PullRequestEvent | undefined => {
  const path = env.GITHUB_EVENT_PATH;
  if (!path) return undefined;
  return parsePullRequestEvent(JSON.parse(readFileSync(path, "utf8")));
};
