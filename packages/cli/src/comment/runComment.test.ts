import { Readable } from "node:stream";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import type { TestRepository } from "../testing/createTestRepository.ts";
import { createTestRepository } from "../testing/createTestRepository.ts";
import type { FakeApi } from "../testing/startFakeApi.ts";
import { startFakeApi } from "../testing/startFakeApi.ts";
import type { CommentCommand } from "./parseComment.ts";
import { runComment } from "./runComment.ts";

let repository: TestRepository;
let api: FakeApi;

const run = (
  overrides: Partial<CommentCommand>,
  env: NodeJS.ProcessEnv = {},
): Promise<void> =>
  runComment({
    name: "comment",
    key: "preview",
    title: undefined,
    pullRequest: undefined,
    source: { kind: "text", text: "Ready" },
    cwd: repository.cwd,
    env: { ...api.env, ...env },
    stdin: Readable.from(["From ", "stdin"]),
    ...overrides,
  });

beforeEach(async () => {
  repository = createTestRepository();
  repository.commit({ file: "first" });
  repository.write("comment.md", "From a file");
  api = await startFakeApi();
  vi.spyOn(console, "log").mockReturnValue();
  vi.spyOn(console, "warn").mockReturnValue();
});

afterEach(async () => {
  vi.restoreAllMocks();
  repository.remove();
  await api.close();
});

test("comments on the pull request of the event", async () => {
  repository.git("switch", "-qc", "feat/button");
  repository.commit({ file: "second" });
  await run({ title: "Preview" }, repository.checkOutPullRequest());
  expect(api.requests).toEqual([
    {
      method: "PUT",
      url: "/api/cli/comments",
      authorization: "Bearer secret",
      body: {
        pullRequest: 12,
        key: "preview",
        title: "Preview",
        body: "Ready",
      },
    },
  ]);
});

test.each([
  [{ kind: "file", path: "comment.md" }, "From a file"],
  [{ kind: "stdin" }, "From stdin"],
] as const)("the body comes from %j", async (source, body) => {
  await run({ pullRequest: 7, source });
  expect(api.requests[0]?.body).toEqual({
    pullRequest: 7,
    key: "preview",
    body,
  });
});

test("outside a pull request, there is nothing to do", async () => {
  await run({}, { REVIEWTOOLS_TOKEN: "" });
  expect(api.requests).toEqual([]);
  expect(vi.mocked(console.log).mock.calls).toEqual([
    ["No pull request: nothing to comment."],
  ]);
});

test.each([
  ["\n", "The comment is empty"],
  [
    "a".repeat(20_001),
    "The comment has 20001 characters, over the limit of 20000",
  ],
])("refuses a comment that cannot be sent, case %#", async (text, error) => {
  await expect(
    run({ pullRequest: 7, source: { kind: "text", text } }),
  ).rejects.toThrow(error);
  expect(api.requests).toEqual([]);
});
