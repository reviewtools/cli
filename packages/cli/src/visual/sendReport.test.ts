import { expect, test, vi } from "vitest";
import type { ApiClient } from "../api/createApiClient.ts";
import { sendReport } from "./sendReport.ts";

const summary = {
  total: 2,
  added: 2,
  changed: 0,
  removed: 0,
  unchanged: 0,
  unstable: 0,
};

const createClient = (overrides: Partial<ApiClient>): ApiClient => ({
  createReport: () =>
    Promise.resolve({ reportId: "report", missingHashes: ["a", "b"] }),
  sendImage: () => Promise.resolve(true),
  finishReport: () => Promise.resolve(),
  getReport: () =>
    Promise.resolve({
      reportId: "report",
      state: { status: "done", summary },
      url: "https://reviewtools.example/report",
    }),
  createMetricReport: () => Promise.resolve(undefined),
  sendComment: () => Promise.resolve(true),
  checkAccess: () => Promise.reject(new Error("Not asked for")),
  getCommitReports: () => Promise.reject(new Error("Not asked for")),
  getImage: () => Promise.resolve(undefined),
  ...overrides,
});

const send = (client: ApiClient): ReturnType<typeof sendReport> =>
  sendReport({
    client,
    commit: { commit: "1".repeat(40), branch: "main", ancestors: [] },
    project: "ui",
    snapshots: ["a", "b"].map((hash) => ({
      storyId: hash,
      title: "UI/Button",
      name: hash,
      variantKey: "light-mobile",
      hash,
      isUnstable: false,
      image: Buffer.from(hash),
    })),
    failures: [],
  });

test("sends the images the server misses, then waits for the comparison", async () => {
  const sendImage = vi.fn<ApiClient["sendImage"]>(() => Promise.resolve(true));
  expect(await send(createClient({ sendImage }))).toEqual({
    status: "done",
    summary,
  });
  expect(sendImage.mock.calls.map(([{ hash }]) => hash)).toEqual(["a", "b"]);
});

test("a limit reached on the way ends the report, not the CI", async () => {
  const finishReport = vi.fn<ApiClient["finishReport"]>();
  expect(
    await send(
      createClient({ sendImage: () => Promise.resolve(false), finishReport }),
    ),
  ).toEqual({ status: "limit-reached" });
  expect(finishReport).not.toHaveBeenCalled();
});
