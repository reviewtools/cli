import type { ColorMode } from "@reviewtools/shared";
import { createApiClient } from "../api/createApiClient.ts";
import { limitReachedMessage } from "../api/limitReachedMessage.ts";
import { readServer } from "../api/readServer.ts";
import { readCommit } from "../git/readCommit.ts";
import type { CapturedStorybook, StorybookSource } from "./captureSnapshots.ts";
import { captureSnapshots } from "./captureSnapshots.ts";
import { createBrowserHolder } from "./createBrowserHolder.ts";
import { describeFailures } from "./describeFailures.ts";
import type { VisualCommand } from "./parseVisual.ts";
import { sendReport } from "./sendReport.ts";

interface RunVisualParams extends VisualCommand {
  cwd: string;
  env: NodeJS.ProcessEnv;
}

const captureAll = async (
  source: StorybookSource,
  modes: readonly ColorMode[],
): Promise<CapturedStorybook> => {
  const browsers = createBrowserHolder();
  try {
    return await captureSnapshots({
      browsers,
      source,
      modes,
    });
  } finally {
    await browsers.close();
  }
};

export const runVisual = async ({
  cwd,
  env,
  source,
  modes,
  project,
  baseBranch,
  pullRequest,
}: RunVisualParams): Promise<void> => {
  // What can be wrong is said before the captures.
  const client = createApiClient(readServer(env));
  const commit = readCommit({ cwd, env, baseBranch, pullRequest });
  if (!(await client.checkAccess(commit.commit))) {
    console.warn(limitReachedMessage);
    return;
  }

  const { snapshots, failures } = await captureAll(source, modes);
  console.log(`Captured ${snapshots.length} snapshots`);
  const failedStories = describeFailures([...snapshots, ...failures]);
  if (failedStories.length > 0) {
    console.warn("Failed stories:");
    for (const failure of failedStories) console.warn(`  ${failure}`);
  }

  const report = await sendReport({
    client,
    commit,
    project,
    snapshots,
    failures,
  });
  if (report.status === "limit-reached") {
    console.warn(limitReachedMessage);
    return;
  }
  const { changed, added, removed, unchanged, unstable } = report.summary;
  console.log(
    `${changed} changed, ${added} added, ${removed} removed, ${unchanged} unchanged, ${unstable} unstable`,
  );
};
