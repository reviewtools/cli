import { afterEach, beforeEach, expect, test, vi } from "vitest";
import type { TestRepository } from "../testing/createTestRepository.ts";
import { createTestRepository } from "../testing/createTestRepository.ts";
import type { FakeApi } from "../testing/startFakeApi.ts";
import { startFakeApi } from "../testing/startFakeApi.ts";
import type { MetricSource } from "./parseMetrics.ts";
import { runMetrics } from "./runMetrics.ts";

const metric = {
  name: "Lint warnings",
  value: 12,
  unit: "count",
  better: "lower",
} as const;

let repository: TestRepository;
let api: FakeApi;

const run = (source: MetricSource): Promise<void> =>
  runMetrics({
    name: "metrics",
    project: "app",
    baseBranch: "main",
    pullRequest: undefined,
    source,
    skipsReview: false,
    cwd: repository.cwd,
    env: api.env,
  });

beforeEach(async () => {
  repository = createTestRepository();
  repository.commit({ file: "first" });
  repository.write("metrics.json", JSON.stringify([metric]));
  api = await startFakeApi();
  vi.spyOn(console, "log").mockReturnValue();
});

afterEach(async () => {
  vi.restoreAllMocks();
  repository.remove();
  await api.close();
});

test.each([
  { kind: "metric", metric },
  { kind: "file", path: "metrics.json" },
] as const)("sends a $kind", async (source) => {
  await run(source);
  expect(api.requests[0]?.body).toMatchObject({
    tool: "metrics",
    project: "app",
    metrics: [metric],
  });
});

test("says which file is missing", async () => {
  await expect(run({ kind: "file", path: "missing.json" })).rejects.toThrow(
    "Cannot read missing.json",
  );
});
