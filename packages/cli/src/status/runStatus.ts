import { resolve } from "node:path";
import type { CommitReports } from "@reviewtools/shared";
import { createApiClient } from "../api/createApiClient.ts";
import { readServer } from "../api/readServer.ts";
import { findCommit } from "../git/findCommit.ts";
import type { RunContext } from "../report/createMetricReporter.ts";
import { describeReports } from "./describeReports.ts";
import { downloadImages } from "./downloadImages.ts";
import type { StatusCommand } from "./parseStatus.ts";
import { selectReports } from "./selectReports.ts";
import { waitForReports } from "./waitForReports.ts";

interface RunStatusParams extends StatusCommand, RunContext {
  pollIntervalMs?: number;
}

const hasChanges = ({ reports }: CommitReports): boolean =>
  reports.some(
    (report) => report.tool === "visual" && report.changes.length > 0,
  );

/** Resolves to the exit code: 0 when there is nothing left to do. */
export const runStatus = async ({
  cwd,
  env,
  commit: givenCommit,
  isWaiting,
  isJson,
  imagesDirectory,
  selection,
  pollIntervalMs,
}: RunStatusParams): Promise<number> => {
  const client = createApiClient(readServer(env));
  const commit = findCommit({ cwd, env, commit: givenCommit });
  const read = async () =>
    selectReports(await client.getCommitReports(commit), selection);
  const commitReports = await (isWaiting
    ? waitForReports({ read, pollIntervalMs })
    : read());
  const directory =
    imagesDirectory === undefined ? undefined : resolve(cwd, imagesDirectory);
  const shown =
    directory === undefined
      ? commitReports
      : await downloadImages({ client, commitReports, directory });

  if (isJson) {
    console.log(JSON.stringify(shown, null, 2));
  } else {
    for (const line of describeReports(shown)) console.log(line);
    if (directory !== undefined && hasChanges(shown)) {
      console.log(`Images in ${directory}`);
    } else if (hasChanges(shown)) {
      // Never with the id of a story in it: whoever wrote the code chose it.
      console.log(
        "Images of a story: add --images .reviewtools --story <the id in brackets>",
      );
    }
  }
  return shown.status === "passing" ? 0 : 1;
};
