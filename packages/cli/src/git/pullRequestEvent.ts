export interface PullRequestEvent {
  number: number;
  /** The last commit pushed, not the merge GitHub Actions checks out. */
  headCommit: string;
  headBranch: string;
  baseBranch: string;
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null;

/** The event file of a GitHub Actions run; undefined for any other event. */
export const parsePullRequestEvent = (
  event: unknown,
): PullRequestEvent | undefined => {
  const pullRequest = isRecord(event) ? event.pull_request : undefined;
  if (
    !isRecord(pullRequest) ||
    !isRecord(pullRequest.head) ||
    !isRecord(pullRequest.base)
  ) {
    return undefined;
  }
  const { number, head, base } = pullRequest;
  if (
    typeof number !== "number" ||
    typeof head.sha !== "string" ||
    typeof head.ref !== "string" ||
    typeof base.ref !== "string"
  ) {
    return undefined;
  }
  return {
    number,
    headCommit: head.sha,
    headBranch: head.ref,
    baseBranch: base.ref,
  };
};
