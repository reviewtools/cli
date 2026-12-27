import { afterEach, beforeEach, expect, test, vi } from "vitest";
import type { TestRepository } from "../testing/createTestRepository.ts";
import { createTestRepository } from "../testing/createTestRepository.ts";
import type { FakeApi } from "../testing/startFakeApi.ts";
import { startFakeApi } from "../testing/startFakeApi.ts";
import type { CoverageCommand } from "./parseCoverage.ts";
import { runCoverage } from "./runCoverage.ts";

const command: CoverageCommand = {
  name: "coverage",
  project: "api",
  baseBranch: "main",
  pullRequest: undefined,
  patterns: ["packages/api/coverage/*/lcov.info"],
  limits: { lines: {}, changedLines: {} },
  skipsReview: false,
};

let repository: TestRepository;
let api: FakeApi;

beforeEach(async () => {
  repository = createTestRepository();
  repository.commit({ "packages/api/src/a.ts": "1\n2\n3\n4\n" });
  // Two shards: each runs a line of its own.
  repository.write(
    "packages/api/coverage/1/lcov.info",
    "SF:src/a.ts\nDA:1,1\nDA:2,0\nDA:3,0\nDA:4,0\nend_of_record\n",
  );
  repository.write(
    "packages/api/coverage/2/lcov.info",
    "SF:src/a.ts\nDA:1,0\nDA:2,1\nDA:3,0\nDA:4,0\nend_of_record\n",
  );
  api = await startFakeApi();
  vi.spyOn(console, "log").mockReturnValue();
  vi.spyOn(console, "warn").mockReturnValue();
});

afterEach(async () => {
  vi.restoreAllMocks();
  repository.remove();
  await api.close();
});

test("a pull request has the coverage of its changed lines", async () => {
  repository.git("switch", "-qc", "feat/button");
  repository.write("packages/api/src/a.ts", "1\ntwo\nthree\n4\n");
  repository.git("commit", "-qam", "change");
  const event = repository.checkOutPullRequest();
  await runCoverage({
    ...command,
    cwd: repository.cwd,
    env: { ...api.env, ...event },
  });
  expect(api.requests[0]?.body).toMatchObject({
    tool: "coverage",
    project: "api",
    pullRequest: 12,
    isMainline: false,
    metrics: [
      { name: "Lines", value: 50 },
      { name: "Changed lines", value: 50 },
    ],
    details: {
      kind: "uncovered-lines",
      files: [{ path: "packages/api/src/a.ts", lines: [[3, 3]] }],
    },
    coverage: {
      files: [
        {
          path: "packages/api/src/a.ts",
          covered: 2,
          total: 4,
          uncovered: [[3, 4]],
          isChanged: true,
        },
      ],
      omitted: 0,
    },
  });
});

test("the base branch has no changed line", async () => {
  await runCoverage({ ...command, cwd: repository.cwd, env: api.env });
  expect(api.requests[0]?.body).toMatchObject({
    isMainline: true,
    metrics: [{ name: "Lines", value: 50 }],
  });
  expect(api.requests[0]?.body).not.toHaveProperty("details");
});

test("a file without coverage is refused", async () => {
  await expect(
    runCoverage({
      ...command,
      patterns: ["packages/api/src/a.ts"],
      cwd: repository.cwd,
      env: api.env,
    }),
  ).rejects.toThrow("No coverage of any line in packages/api/src/a.ts");
});
