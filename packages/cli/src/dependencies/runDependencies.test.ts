import { afterEach, beforeEach, expect, test, vi } from "vitest";
import type { MetricReportInput } from "@reviewtools/shared";
import type { TestRepository } from "../testing/createTestRepository.ts";
import { createTestRepository } from "../testing/createTestRepository.ts";
import type { FakeApi } from "../testing/startFakeApi.ts";
import { startFakeApi } from "../testing/startFakeApi.ts";
import type { DependenciesCommand } from "./parseDependencies.ts";
import { runDependencies } from "./runDependencies.ts";

let repository: TestRepository;
let api: FakeApi;

const lock = (...packages: [name: string, version: string][]): string =>
  `# yarn lockfile v1\n\n${packages
    .map(([name, version]) => `${name}@${version}:\n  version "${version}"\n`)
    .join("\n")}`;

const manifest = (dependencies: Record<string, string>): string =>
  JSON.stringify({ dependencies });

const run = (
  overrides: Partial<DependenciesCommand> = {},
  env: NodeJS.ProcessEnv = {},
): Promise<void> =>
  runDependencies({
    name: "dependencies",
    project: "app",
    baseBranch: "main",
    pullRequest: undefined,
    lockfile: undefined,
    isAudited: false,
    maxPackages: undefined,
    maxDuplicates: undefined,
    cwd: repository.cwd,
    env: { ...api.env, ...env },
    ...overrides,
  });

const readReport = () => api.requests[0]?.body as MetricReportInput;

beforeEach(async () => {
  repository = createTestRepository();
  api = await startFakeApi();
  vi.spyOn(console, "log").mockReturnValue();
});

afterEach(async () => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  repository.remove();
  await api.close();
});

test("on the base branch, counts the packages", async () => {
  repository.commit({
    "yarn.lock": lock(["a", "1.0.0"], ["a", "2.0.0"], ["b", "1.0.0"]),
  });
  await run({ maxPackages: 2, maxDuplicates: 0 });
  expect(readReport()).toMatchObject({
    tool: "dependencies",
    isMainline: true,
    metrics: [
      {
        name: "Packages",
        value: 3,
        unit: "count",
        better: "neutral",
        limits: { max: 2 },
      },
      {
        name: "Duplicated packages",
        value: 1,
        unit: "count",
        better: "lower",
        limits: { max: 0 },
      },
    ],
  });
  expect(readReport().packages).toEqual({
    duplicated: [{ name: "a", versions: ["2.0.0", "1.0.0"] }],
    omitted: 0,
  });
  expect(readReport()).not.toHaveProperty("details");
});

test("a pull request lists what it changes, not what others did since", async () => {
  repository.commit({
    "app/yarn.lock": lock(["a", "1.0.0"], ["b", "1.0.0"], ["m", "1.0.0"]),
    "app/package.json": manifest({ a: "1.0.0" }),
  });
  repository.git("switch", "-qc", "feat/c");
  repository.commit({
    "app/yarn.lock": lock(
      ["a", "1.0.0"],
      ["b", "1.0.0"],
      ["m", "1.1.0"],
      ["c", "1.0.0"],
    ),
    "app/web/package.json": JSON.stringify({
      dependencies: null,
      devDependencies: { c: "1.0.0" },
    }),
    "app/fixtures/package.json": "null",
  });
  repository.git("switch", "-q", "main");
  repository.commit({
    "app/yarn.lock": lock(["a", "1.2.0"], ["b", "1.0.0"], ["m", "1.0.0"]),
  });
  repository.git("switch", "-q", "feat/c");
  const event = repository.checkOutPullRequest();
  repository.write(
    "app/node_modules/c/package.json",
    '{"version":"1.0.0","license":"MIT"}',
  );
  await run({ lockfile: "app/yarn.lock" }, event);
  expect(readReport().details).toEqual({
    kind: "dependencies",
    added: [
      {
        name: "c",
        version: "1.0.0",
        isDirect: true,
        isDev: true,
        bytes: 35,
        license: "MIT",
      },
    ],
    removed: [],
    changed: [{ name: "m", from: "1.0.0", to: "1.1.0", isDirect: false }],
    duplicated: [],
    vulnerabilities: [],
    omitted: 0,
  });
});

test.each([
  ["the same packages", { "yarn.lock": lock(["a", "1.0.0"]) }],
  ["no lockfile on the base", { file: "first" }],
])("no details with %s", async (_, base) => {
  repository.commit(base);
  repository.git("switch", "-qc", "feat/c");
  repository.commit({ "yarn.lock": lock(["a", "1.0.0"]), other: "file" });
  await run({ pullRequest: 12 });
  expect(readReport()).toMatchObject({ pullRequest: 12 });
  expect(readReport()).not.toHaveProperty("details");
});

test("with an audit, lists the vulnerabilities of what is new", async () => {
  repository.commit({ "yarn.lock": lock(["old", "1.0.0"], ["a", "1.0.0"]) });
  repository.git("switch", "-qc", "feat/a");
  repository.commit({ "yarn.lock": lock(["old", "1.0.0"], ["a", "2.0.0"]) });
  const advisory = (id: number) => ({
    id,
    title: "Injection",
    severity: "high",
  });
  const fetchServer = globalThis.fetch;
  vi.stubGlobal("fetch", (url: string, init: RequestInit) =>
    url.startsWith("https://registry.npmjs.org/")
      ? Promise.resolve(Response.json({ old: [advisory(1)], a: [advisory(2)] }))
      : fetchServer(url, init),
  );
  await run({ pullRequest: 12, isAudited: true });
  const { metrics, details, packages } = readReport();
  expect(metrics.at(-1)).toEqual({
    name: "Vulnerabilities",
    value: 2,
    unit: "count",
    better: "lower",
  });
  expect(details).toMatchObject({
    vulnerabilities: [
      { name: "a", version: "2.0.0", severity: "high", title: "Injection" },
    ],
  });
  expect(packages?.vulnerabilities).toEqual([
    { name: "a", version: "2.0.0", severity: "high", title: "Injection" },
    { name: "old", version: "1.0.0", severity: "high", title: "Injection" },
  ]);
  expect(JSON.stringify({ details, packages })).not.toContain('"id"');
});

test("says which lockfile it needs", async () => {
  repository.commit({ file: "first" });
  await expect(run()).rejects.toThrow(
    "No lockfile here: pnpm-lock.yaml, package-lock.json, yarn.lock, bun.lock are supported. Give its path with --lockfile.",
  );
  await expect(run({ lockfile: "bun.lockb" })).rejects.toThrow(
    "Cannot read bun.lockb: --lockfile must be one of pnpm-lock.yaml, package-lock.json, yarn.lock, bun.lock",
  );
  repository.write("yarn.lock", lock(["a", "1.0.0"]));
  await expect(run()).rejects.toThrow(
    /^yarn\.lock is not in the commit [\da-f]{7}: commit it first$/,
  );
  repository.write("package-lock.json", "{}");
  await expect(run()).rejects.toThrow(
    "Several lockfiles here: choose one of package-lock.json, yarn.lock with --lockfile",
  );
});

test("a lockfile it cannot read is not an empty one", async () => {
  repository.commit({ "package-lock.json": "{}" });
  await expect(run()).rejects.toThrow(
    /^Cannot read package-lock\.json of the commit [\da-f]{7}: it has no packages$/,
  );
  expect(api.requests).toEqual([]);
});
