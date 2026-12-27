import { afterEach, beforeEach, expect, test } from "vitest";
import type { TestRepository } from "../testing/createTestRepository.ts";
import { createTestRepository } from "../testing/createTestRepository.ts";
import { findCommit } from "./findCommit.ts";

let repository: TestRepository;

const find = (commit?: string, env: NodeJS.ProcessEnv = {}): string =>
  findCommit({ cwd: repository.cwd, env, commit });

beforeEach(() => {
  repository = createTestRepository();
});

afterEach(() => {
  repository.remove();
});

test("the current commit, whatever is not committed", () => {
  const head = repository.commit({ file: "first" });
  repository.write("file", "changed");
  expect(find()).toBe(head);
});

test("that of the pull request, not the merge that is checked out", () => {
  repository.commit({ file: "first" });
  repository.git("switch", "-qc", "feat/button");
  const head = repository.commit({ file: "second" });
  const env = repository.checkOutPullRequest();
  expect(find(undefined, env)).toBe(head);
  const merge = repository.git("rev-parse", "HEAD");
  expect(find(merge, env)).toBe(merge);
});

test("the first digits are enough for a commit of the clone", () => {
  const head = repository.commit({ file: "first" });
  expect(find(head.slice(0, 8))).toBe(head);
  expect(() => find("1234567")).toThrow(
    "No commit 1234567 here: give its 40 digits",
  );
});

test("a whole commit does not have to be in the clone", () => {
  expect(find("A".repeat(40))).toBe("a".repeat(40));
  expect(() => find()).toThrow("No commit here: give one with --commit");
});
