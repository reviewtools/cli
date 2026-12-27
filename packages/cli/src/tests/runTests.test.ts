import { afterEach, beforeEach, expect, test, vi } from "vitest";
import type { TestRepository } from "../testing/createTestRepository.ts";
import { createTestRepository } from "../testing/createTestRepository.ts";
import type { FakeApi } from "../testing/startFakeApi.ts";
import { startFakeApi } from "../testing/startFakeApi.ts";
import type { TestsCommand } from "./parseTests.ts";
import { runTests } from "./runTests.ts";

const command: TestsCommand = {
  name: "tests",
  project: "api",
  baseBranch: "main",
  pullRequest: undefined,
  patterns: ["reports/*.xml"],
};

let repository: TestRepository;
let api: FakeApi;

beforeEach(async () => {
  repository = createTestRepository();
  repository.commit({ file: "first" });
  api = await startFakeApi();
  vi.spyOn(console, "log").mockReturnValue();
});

afterEach(async () => {
  vi.restoreAllMocks();
  repository.remove();
  await api.close();
});

test("adds up the reports, and a failure fails no command", async () => {
  repository.write(
    "reports/1.xml",
    '<testsuite><testcase name="adds" time="1"/></testsuite>',
  );
  repository.write(
    "reports/2.xml",
    '<testsuite><testcase name="carries" time="2"><failure message="no"/></testcase></testsuite>',
  );
  await runTests({ ...command, cwd: repository.cwd, env: api.env });
  expect(api.requests[0]?.body).toMatchObject({
    tool: "tests",
    metrics: [
      { name: "Tests", value: 2 },
      { name: "Failed", value: 1 },
      { name: "Skipped", value: 0 },
      { name: "Duration", value: 3000 },
    ],
    details: {
      kind: "failed-tests",
      tests: [{ name: "carries", message: "no" }],
    },
  });
  expect(vi.mocked(console.log).mock.calls.flat()).toContain(
    "Failed: 1, over the limit of 0",
  );
});

test("says which file is not a report", async () => {
  repository.write("reports/1.xml", "<html></html>");
  await expect(
    runTests({ ...command, cwd: repository.cwd, env: api.env }),
  ).rejects.toThrow("reports/1.xml is not a JUnit XML report");
  expect(api.requests).toEqual([]);
});
