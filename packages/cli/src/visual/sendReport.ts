import { setTimeout } from "node:timers/promises";
import type {
  CommitInput,
  StoryFailure,
  VisualSummary,
} from "@reviewtools/shared";
import { CliError } from "../CliError.ts";
import type { ApiClient } from "../api/createApiClient.ts";
import type { CapturedSnapshot } from "./captureSnapshots.ts";

const parallelUploads = 6;
const pollIntervalMs = 1000;
const comparisonTimeoutMs = 10 * 60_000;

interface SendReportParams {
  client: ApiClient;
  commit: CommitInput;
  project: string;
  snapshots: readonly CapturedSnapshot[];
  failures: StoryFailure[];
}

const waitForSummary = async (
  client: ApiClient,
  reportId: string,
): Promise<VisualSummary> => {
  const deadline = Date.now() + comparisonTimeoutMs;
  while (Date.now() < deadline) {
    const { state } = await client.getReport(reportId);
    if (state.status === "done") return state.summary;
    if (state.status === "failed") {
      throw new CliError("The server could not compare the images");
    }
    await setTimeout(pollIntervalMs);
  }
  throw new CliError("The server is still comparing the images");
};

export const sendReport = async ({
  client,
  commit,
  project,
  snapshots,
  failures,
}: SendReportParams): Promise<VisualSummary> => {
  const created = await client.createReport({
    ...commit,
    project,
    snapshots: snapshots.map(({ image, ...snapshot }) => snapshot),
    failures,
  });

  const { reportId, missingHashes } = created;
  console.log(`Sending ${missingHashes.length} new images`);
  const images = new Map(snapshots.map(({ hash, image }) => [hash, image]));
  const remaining = missingHashes.values();
  let hasFailed = false;
  const sendRemaining = async (): Promise<void> => {
    for (const hash of remaining) {
      if (hasFailed) return;
      const image = images.get(hash);
      if (!image) throw new Error(`The server asks for an unknown ${hash}`);
      try {
        await client.sendImage({ reportId, hash, image });
      } catch (error) {
        // The others stop too.
        hasFailed = true;
        throw error;
      }
    }
  };
  // They share the iterator: each takes the next image once done with its own.
  await Promise.all(Array.from({ length: parallelUploads }, sendRemaining));

  await client.finishReport(reportId);
  return waitForSummary(client, reportId);
};
