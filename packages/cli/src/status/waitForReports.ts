import { setTimeout } from "node:timers/promises";
import type { CommitReports } from "@reviewtools/shared";

const defaultPollIntervalMs = 5000;
const maxWaitMs = 15 * 60_000;

/** Nothing sent yet is pending too. */
const isPending = ({ status, reports }: CommitReports): boolean =>
  status === "pending" || reports.some((report) => report.status === "pending");

interface WaitForReportsParams {
  read: () => Promise<CommitReports>;
  pollIntervalMs?: number | undefined;
  timeoutMs?: number | undefined;
}

/** Those of the last read, even when some are still pending after all. */
export const waitForReports = async ({
  read,
  pollIntervalMs = defaultPollIntervalMs,
  timeoutMs = maxWaitMs,
}: WaitForReportsParams): Promise<CommitReports> => {
  const deadline = Date.now() + timeoutMs;
  for (;;) {
    const reports = await read();
    if (!isPending(reports) || Date.now() + pollIntervalMs > deadline) {
      return reports;
    }
    await setTimeout(pollIntervalMs);
  }
};
