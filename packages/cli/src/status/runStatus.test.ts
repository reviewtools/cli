import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import type { CommitReports } from "@reviewtools/shared";
import {
  createTestChange,
  createTestReports,
  createTestStories,
} from "../testing/createTestReports.ts";
import type { TestRepository } from "../testing/createTestRepository.ts";
import { createTestRepository } from "../testing/createTestRepository.ts";
import type { FakeApi } from "../testing/startFakeApi.ts";
import { startFakeApi } from "../testing/startFakeApi.ts";
import type { DownloadedReports } from "./downloadImages.ts";
import type { StatusCommand } from "./parseStatus.ts";
import { runStatus } from "./runStatus.ts";

const hashA = "a".repeat(64);
const hashB = "b".repeat(64);
const hashC = "c".repeat(64);

let repository: TestRepository;
let api: FakeApi | undefined;

const start = async (
  commitReports: CommitReports[],
  images: Record<string, string> = {},
): Promise<FakeApi> => {
  api = await startFakeApi({ commitReports, images });
  return api;
};

const run = (overrides: Partial<StatusCommand> = {}): Promise<number> =>
  runStatus({
    name: "status",
    commit: undefined,
    isWaiting: false,
    isJson: false,
    imagesDirectory: undefined,
    selection: { tool: undefined, project: undefined, stories: [] },
    cwd: repository.cwd,
    env: api?.env ?? {},
    pollIntervalMs: 1,
    ...overrides,
  });

const readOutput = (): string =>
  vi
    .mocked(console.log)
    .mock.calls.map(([line]) => String(line))
    .join("\n");

const listRequests = (): (string | undefined)[] =>
  api?.requests.map(({ url }) => url) ?? [];

beforeEach(() => {
  repository = createTestRepository();
  repository.commit({ file: "first" });
  vi.spyOn(console, "log").mockReturnValue();
});

afterEach(async () => {
  vi.restoreAllMocks();
  repository.remove();
  await api?.close();
  api = undefined;
});

test("reads the current commit, even with changes in progress", async () => {
  repository.write("file", "changed");
  const { requests } = await start([createTestReports()]);
  expect(await run()).toBe(0);
  expect(requests).toEqual([
    {
      method: "GET",
      url: `/api/cli/commits/${repository.git("rev-parse", "HEAD")}`,
      authorization: "Bearer secret",
      body: undefined,
    },
  ]);
  expect(readOutput()).toContain("size/website: passing");
});

test.each(["failing", "waiting", "pending"] as const)(
  "a commit that is %s exits with 1",
  async (status) => {
    await start([createTestReports({ status })]);
    expect(await run()).toBe(1);
  },
);

test("waits when it is asked to", async () => {
  await start([
    createTestReports({ status: "pending", reports: [] }),
    createTestReports(),
  ]);
  expect(await run({ isWaiting: true })).toBe(0);
  expect(listRequests()).toHaveLength(2);
});

test("the json is all there is on the standard output", async () => {
  const reports = createTestReports({
    status: "waiting",
    reports: [createTestStories()],
  });
  await start([reports]);
  expect(await run({ isJson: true })).toBe(1);
  expect(JSON.parse(readOutput())).toEqual(reports);
});

test("downloads each image once, and says where it is", async () => {
  await start(
    [
      createTestReports({
        status: "waiting",
        reports: [
          createTestStories({
            changes: [
              createTestChange(),
              // The same images, on another screen.
              createTestChange({ variantKey: "light-desktop" }),
              createTestChange({
                storyId: "../new",
                status: "added",
                baseHash: null,
                headHash: hashC,
                hasDiff: false,
              }),
              createTestChange({
                storyId: "gone",
                status: "removed",
                baseHash: "d".repeat(64),
                headHash: null,
                hasDiff: false,
              }),
            ],
          }),
        ],
      }),
    ],
    {
      [`/images/${hashA}`]: "before",
      [`/images/${hashB}`]: "after",
      [`/images/${hashC}`]: "new",
      [`/diffs/${hashA}/${hashB}`]: "difference",
    },
  );
  expect(await run({ isJson: true, imagesDirectory: ".reviewtools" })).toBe(1);

  const { reports } = JSON.parse(readOutput()) as DownloadedReports;
  const [report] = reports;
  if (report?.tool !== "visual") throw new Error("No report of the stories");
  const [button, sameButton, added, removed] = report.changes.map(
    ({ files }) => files,
  );
  const directory = join(repository.cwd, ".reviewtools");
  const name = "ui--ui-button--preview--light-mobile";
  expect(button).toEqual({
    before: join(directory, `${name}.before.png`),
    after: join(directory, `${name}.after.png`),
    diff: join(directory, `${name}.diff.png`),
  });
  expect(sameButton).toEqual(button);
  expect(added).toMatchObject({ before: null, diff: null });
  // The server does not have it any more.
  expect(removed).toEqual({ before: null, after: null, diff: null });
  expect(readdirSync(directory)).toHaveLength(4);
  expect(readFileSync(button!.diff!, "utf8")).toBe("difference");
  expect(readFileSync(added!.after!, "utf8")).toBe("new");
  expect(listRequests()).toHaveLength(6);
});

test("downloads the images of a story alone, and says how to have them", async () => {
  const reports = createTestReports({
    status: "failing",
    reports: [
      createTestStories({
        changes: [
          createTestChange(),
          createTestChange({ storyId: "ui-modal--open", headHash: hashC }),
        ],
      }),
    ],
  });
  await start([reports, reports], {
    [`/images/${hashA}`]: "before",
    [`/images/${hashC}`]: "after",
    [`/diffs/${hashA}/${hashC}`]: "difference",
  });
  await run();
  expect(readOutput()).toContain("[ui-modal--open]");
  expect(readOutput()).toContain("--images .reviewtools --story");

  const selection = {
    tool: undefined,
    project: undefined,
    stories: ["ui-modal--open"],
  };
  await run({ selection, imagesDirectory: ".reviewtools" });
  expect(readdirSync(join(repository.cwd, ".reviewtools"))).toEqual([
    "ui--ui-modal--open--light-mobile.after.png",
    "ui--ui-modal--open--light-mobile.before.png",
    "ui--ui-modal--open--light-mobile.diff.png",
  ]);
});

test("without a story that changed, no directory is made", async () => {
  await start([createTestReports()]);
  expect(await run({ imagesDirectory: ".reviewtools" })).toBe(0);
  expect(readdirSync(repository.cwd)).not.toContain(".reviewtools");
  expect(readOutput()).not.toContain("Images in");
});
