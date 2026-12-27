import { expect, test } from "vitest";
import { parsePullRequestEvent } from "./pullRequestEvent.ts";

test("reads the pushed commit of a pull request", () => {
  expect(
    parsePullRequestEvent({
      action: "synchronize",
      pull_request: {
        number: 12,
        head: { sha: "abc", ref: "feat/button" },
        base: { sha: "def", ref: "main" },
      },
    }),
  ).toEqual({
    number: 12,
    headCommit: "abc",
    headBranch: "feat/button",
    baseBranch: "main",
  });
});

test.each([[undefined], [{ ref: "refs/heads/main" }], [{ pull_request: {} }]])(
  "%j is no pull request",
  (event) => {
    expect(parsePullRequestEvent(event)).toBe(undefined);
  },
);
