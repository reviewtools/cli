import { execFileSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, expect, test } from "vitest";
import { readCommit } from "./readCommit.ts";

let cwd: string;

const git = (...args: string[]): string =>
  execFileSync(
    "git",
    ["-c", "user.name=test", "-c", "user.email=test@example.com", ...args],
    // Neither the hooks nor the signing key of the machine.
    { cwd, encoding: "utf8", env: { ...process.env, GIT_CONFIG_GLOBAL: "" } },
  ).trim();

const commitFile = (content: string): string => {
  writeFileSync(join(cwd, "file"), content);
  git("add", ".");
  git("commit", "-qm", content);
  return git("rev-parse", "HEAD");
};

beforeEach(() => {
  cwd = mkdtempSync(join(tmpdir(), "reviewtools-git-"));
  git("init", "-q", "-b", "main");
});

afterEach(() => {
  rmSync(cwd, { recursive: true });
});

test("a branch is compared with where it left the base branch", () => {
  const first = commitFile("first");
  const second = commitFile("second");
  git("switch", "-qc", "feat/button");
  commitFile("third");
  const head = commitFile("fourth");
  expect(readCommit({ cwd, env: {}, baseBranch: "main" })).toEqual({
    commit: head,
    branch: "feat/button",
    ancestors: [second, first],
  });
});

test("the base branch is compared with its commits before", () => {
  const first = commitFile("first");
  const second = commitFile("second");
  expect(readCommit({ cwd, env: {}, baseBranch: "main" })).toEqual({
    commit: second,
    branch: "main",
    ancestors: [first],
  });
});

test("in a pull request, the commit is the one pushed, not the merge", () => {
  const first = commitFile("first");
  git("switch", "-qc", "feat/button");
  const head = commitFile("second");
  git("switch", "-q", "--detach", "main");
  git("merge", "-q", "--no-ff", "-m", "merge", "feat/button");
  const eventPath = join(cwd, ".git/event.json");
  writeFileSync(
    eventPath,
    JSON.stringify({
      pull_request: {
        number: 12,
        head: { sha: head, ref: "feat/button" },
        base: { ref: "main" },
      },
    }),
  );
  expect(
    readCommit({
      cwd,
      env: { CI: "true", GITHUB_EVENT_PATH: eventPath },
      baseBranch: "develop",
    }),
  ).toEqual({
    commit: head,
    branch: "feat/button",
    pullRequest: 12,
    ancestors: [first],
  });
});

test("a merge is compared with the base branch it was made with", () => {
  const first = commitFile("first");
  git("switch", "-qc", "feat/button");
  writeFileSync(join(cwd, "other"), "other");
  git("add", ".");
  git("commit", "-qm", "other");
  const head = git("rev-parse", "HEAD");
  // Another pull request is merged: the files that are tested have it too.
  git("switch", "-q", "main");
  const second = commitFile("second");
  git("switch", "-q", "--detach", "main");
  git("merge", "-q", "--no-ff", "-m", "merge", "feat/button");
  // And one more since, which they do not have.
  git(
    "branch",
    "-f",
    "main",
    git("commit-tree", "-p", "main", "-m", "third", "main^{tree}"),
  );
  const eventPath = join(cwd, ".git/event.json");
  writeFileSync(
    eventPath,
    JSON.stringify({
      pull_request: {
        number: 12,
        head: { sha: head, ref: "feat/button" },
        base: { ref: "main" },
      },
    }),
  );
  const env = { CI: "true", GITHUB_EVENT_PATH: eventPath };
  expect(readCommit({ cwd, env, baseBranch: "main" })).toMatchObject({
    commit: head,
    ancestors: [second, first],
  });

  // A workflow that checks out the pull request alone.
  git("switch", "-q", "feat/button");
  expect(readCommit({ cwd, env, baseBranch: "main" })).toMatchObject({
    commit: head,
    ancestors: [first],
  });
});

test("a pull request given by hand is about the last commit", () => {
  const first = commitFile("first");
  git("switch", "-qc", "feat/button");
  const head = commitFile("second");
  expect(
    readCommit({ cwd, env: {}, baseBranch: "main", pullRequest: 12 }),
  ).toEqual({
    commit: head,
    branch: "feat/button",
    pullRequest: 12,
    ancestors: [first],
  });
});

test("refuses changes that no commit holds, but in a CI", () => {
  commitFile("first");
  writeFileSync(join(cwd, "file"), "edited");
  expect(() => readCommit({ cwd, env: {}, baseBranch: "main" })).toThrow(
    "Commit your changes first",
  );
  expect(
    readCommit({ cwd, env: { CI: "true" }, baseBranch: "main" }).branch,
  ).toBe("main");
});

test("a shallow clone says how to get the history", () => {
  commitFile("first");
  commitFile("second");
  const origin = cwd;
  cwd = mkdtempSync(join(tmpdir(), "reviewtools-shallow-"));
  try {
    git("clone", "-q", "--depth=1", `file://${origin}`, ".");
    expect(() => readCommit({ cwd, env: {}, baseBranch: "main" })).toThrow(
      "fetch-depth: 0",
    );
  } finally {
    rmSync(origin, { recursive: true });
  }
});
