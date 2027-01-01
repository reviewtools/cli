import { afterEach, beforeEach, expect, test, vi } from "vitest";
import type { TestRepository } from "../testing/createTestRepository.ts";
import { createTestRepository } from "../testing/createTestRepository.ts";
import type { FakeApi } from "../testing/startFakeApi.ts";
import { startFakeApi } from "../testing/startFakeApi.ts";
import { runApi } from "./runApi.ts";

let repository: TestRepository;
let api: FakeApi;

const run = (...patterns: string[]): Promise<void> =>
  runApi({
    name: "api",
    project: "library",
    baseBranch: "main",
    pullRequest: undefined,
    patterns,
    skipsReview: false,
    cwd: repository.cwd,
    env: api.env,
  });

beforeEach(async () => {
  repository = createTestRepository();
  repository.commit({ file: "first" });
  repository.write(
    "dist/index.d.ts",
    "export declare const b: 1;\nexport declare const a: 1;\n",
  );
  api = await startFakeApi();
  vi.spyOn(console, "log").mockReturnValue();
});

afterEach(async () => {
  vi.restoreAllMocks();
  repository.remove();
  await api.close();
});

test("sends the exports by name, and how many there are", async () => {
  await run("dist/index.d.ts");
  expect(api.requests[0]?.body).toMatchObject({
    tool: "api",
    metrics: [{ name: "Exports", value: 2, unit: "count", better: "neutral" }],
    exports: [
      { name: "a", signature: "const a: 1" },
      { name: "b", signature: "const b: 1" },
    ],
  });
  expect(api.requests[0]?.body).not.toHaveProperty("details");
  expect(vi.mocked(console.log).mock.calls).toEqual([
    ["https://reviewtools.example/metrics/report"],
    ["Exports: 2"],
  ]);
});

test("with several entries, a name says which one it is of", async () => {
  repository.write("dist/node/server.d.ts", "export type Server = 1;");
  await run("dist/**/*.d.ts");
  expect(api.requests[0]?.body).toMatchObject({
    exports: [
      { name: "index.d.ts#a" },
      { name: "index.d.ts#b" },
      { name: "node/server.d.ts#Server" },
    ],
  });
});

test("an entry that exports nothing is a mistake", async () => {
  repository.write("dist/empty.d.ts", "export {};");
  await expect(run("dist/empty.d.ts")).rejects.toThrow(
    "dist/empty.d.ts exports nothing",
  );
});
