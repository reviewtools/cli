import { brotliCompressSync, gzipSync } from "node:zlib";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { LimitReachedError } from "../LimitReachedError.ts";
import type { FakeApi } from "../testing/startFakeApi.ts";
import { startFakeApi } from "../testing/startFakeApi.ts";
import type { TestRepository } from "../testing/createTestRepository.ts";
import { createTestRepository } from "../testing/createTestRepository.ts";
import type { SizeCommand } from "./parseSize.ts";
import { runSize } from "./runSize.ts";

const content = "content ".repeat(500);

const command: SizeCommand = {
  name: "size",
  project: "website",
  baseBranch: "main",
  pullRequest: undefined,
  patterns: ["dist"],
  compression: "none",
  isTotalOnly: false,
  totalName: "Total",
  hasModules: false,
  limits: { max: 3000 },
  skipsReview: false,
};

let repository: TestRepository;
let api: FakeApi | undefined;

beforeEach(() => {
  repository = createTestRepository();
  repository.commit({ file: "first" });
  repository.write("dist/index-3fa9c1d2.js", content);
  vi.spyOn(console, "log").mockReturnValue();
  vi.spyOn(console, "warn").mockReturnValue();
});

afterEach(async () => {
  vi.restoreAllMocks();
  repository.remove();
  await api?.close();
  api = undefined;
});

test("sends the size of the files, and prints what moved", async () => {
  api = await startFakeApi({
    base: [{ name: "Total", value: 2800, unit: "bytes", better: "lower" }],
  });
  await runSize({ ...command, cwd: repository.cwd, env: api.env });
  expect(api.requests).toEqual([
    {
      method: "POST",
      url: "/api/cli/metric-reports",
      authorization: "Bearer secret",
      body: {
        commit: repository.git("rev-parse", "HEAD"),
        branch: "main",
        ancestors: [],
        tool: "size",
        project: "website",
        isMainline: true,
        metrics: [
          {
            name: "Total",
            value: 4000,
            unit: "bytes",
            better: "lower",
            limits: { max: 3000 },
          },
          {
            name: "dist/index-[hash].js",
            value: 4000,
            unit: "bytes",
            better: "lower",
          },
        ],
      },
    },
  ]);
  expect(vi.mocked(console.log).mock.calls).toEqual([
    ["https://reviewtools.example/metrics/report"],
    ["Total: 4 kB (+1.2 kB), over the limit of 3 kB"],
  ]);
});

test("tells the server when no one has to accept a change", async () => {
  api = await startFakeApi();
  await runSize({
    ...command,
    skipsReview: true,
    cwd: repository.cwd,
    env: api.env,
  });
  expect(api.requests[0]?.body).toMatchObject({ skipsReview: true });
});

test.each([
  ["gzip", gzipSync(content, { level: 9 }).length],
  ["brotli", brotliCompressSync(content).length],
] as const)(
  "the total alone, compressed with %s",
  async (compression, value) => {
    api = await startFakeApi();
    await runSize({
      ...command,
      compression,
      isTotalOnly: true,
      totalName: "Bundle",
      cwd: repository.cwd,
      env: api.env,
    });
    expect(api.requests[0]?.body).toMatchObject({
      metrics: [{ name: "Bundle", value }],
    });
  },
);

test("a pull request is not the mainline", async () => {
  repository.git("switch", "-qc", "feat/button");
  const head = repository.commit({ file: "second" });
  const event = repository.checkOutPullRequest();
  api = await startFakeApi();
  await runSize({
    ...command,
    cwd: repository.cwd,
    env: { ...api.env, ...event },
  });
  expect(api.requests[0]?.body).toMatchObject({
    commit: head,
    pullRequest: 12,
    isMainline: false,
  });
});

test("says which limit is reached", async () => {
  api = await startFakeApi({ isLimitReached: true });
  await expect(
    runSize({ ...command, cwd: repository.cwd, env: api.env }),
  ).rejects.toThrow(new LimitReachedError("come back tomorrow"));
});

test("the modules of a bundle come after its files, without its maps", async () => {
  repository.write(
    "dist/index-3fa9c1d2.js.map",
    JSON.stringify({
      version: 3,
      sources: ["../src/index.ts", "../node_modules/react/index.js"],
      sourcesContent: ["const secret = 1;", ""],
      mappings: "AAAA,gBCAA",
    }),
  );
  api = await startFakeApi();
  await runSize({
    ...command,
    hasModules: true,
    cwd: repository.cwd,
    env: api.env,
  });
  const module = { unit: "bytes", better: "lower", group: "Modules" };
  expect(api.requests[0]?.body).toMatchObject({
    metrics: [
      { name: "Total", value: 4000 },
      { name: "dist/index-[hash].js", value: 4000 },
      { name: "react", value: 3984, ...module },
      { name: "src/", value: 16, ...module },
    ],
  });
  expect(JSON.stringify(api.requests)).not.toContain("secret =");
});
