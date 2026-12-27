import { expect, test, vi } from "vitest";
import {
  createTestNumbers,
  createTestReports,
  createTestStories,
} from "../testing/createTestReports.ts";
import { waitForReports } from "./waitForReports.ts";

const nothingSent = createTestReports({ status: "pending", reports: [] });

test("waits for a first report, then for each to be compared", async () => {
  const comparing = createTestReports({
    status: "failing",
    reports: [
      createTestNumbers({ status: "failing" }),
      createTestStories({ status: "pending" }),
    ],
  });
  const toReview = createTestReports({
    status: "waiting",
    reports: [createTestStories()],
  });
  const read = vi
    .fn<() => Promise<typeof toReview>>()
    .mockResolvedValueOnce(nothingSent)
    .mockResolvedValueOnce(comparing)
    .mockResolvedValue(toReview);
  // A person is not waited for.
  expect(await waitForReports({ read, pollIntervalMs: 0 })).toBe(toReview);
  expect(read).toHaveBeenCalledTimes(3);
});

test("says where it stands once it waited enough", async () => {
  const read = vi.fn<() => Promise<typeof nothingSent>>(() =>
    Promise.resolve(nothingSent),
  );
  expect(await waitForReports({ read, pollIntervalMs: 2, timeoutMs: 20 })).toBe(
    nothingSent,
  );
  expect(read.mock.calls.length).toBeGreaterThan(1);
});
