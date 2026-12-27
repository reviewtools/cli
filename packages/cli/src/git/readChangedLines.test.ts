import { afterEach, beforeEach, expect, test } from "vitest";
import type { TestRepository } from "../testing/createTestRepository.ts";
import { createTestRepository } from "../testing/createTestRepository.ts";
import { createGit } from "./createGit.ts";
import { readChangedLines } from "./readChangedLines.ts";

let repository: TestRepository;

const read = (env: NodeJS.ProcessEnv): Record<string, number[]> =>
  Object.fromEntries(
    [
      ...readChangedLines({
        git: createGit(repository.cwd),
        env,
        baseBranch: "main",
      }),
    ].map(([path, lines]) => [path, [...lines]]),
  );

beforeEach(() => {
  repository = createTestRepository();
  repository.commit({ "a.ts": "1\n2\n3\n", "b.ts": "1\n" });
  repository.git("switch", "-qc", "feat/button");
  repository.commit({ "a.ts": "1\ntwo\n3\n", "src/é à.ts": "1\n" });
  // The base branch goes on.
  repository.git("switch", "-q", "main");
  repository.commit({ "a.ts": "0\n1\n2\n3\n", "b.ts": "1\n2\n" });
  repository.git("switch", "-q", "feat/button");
});

afterEach(() => {
  repository.remove();
});

test("a branch changed what it did since it left the base branch", () => {
  expect(read({})).toEqual({ "a.ts": [2], "src/é à.ts": [1] });
});

test("the merge of a pull request is numbered as it was tested", () => {
  const event = repository.checkOutPullRequest();
  expect(read(event)).toEqual({ "a.ts": [3], "src/é à.ts": [1] });
});

test("the configuration of git changes nothing", () => {
  repository.git("config", "diff.noprefix", "true");
  repository.git("config", "diff.interHunkContext", "10");
  repository.git("config", "color.diff", "always");
  expect(read({})).toEqual({ "a.ts": [2], "src/é à.ts": [1] });
});
