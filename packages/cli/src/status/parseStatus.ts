import { parseArgs } from "node:util";
import type { CommandDefinition } from "../command/CommandDefinition.ts";
import { environmentUsage } from "../command/environmentUsage.ts";

export interface StatusCommand {
  name: "status";
  /** Its first digits at least; the current one when it is not given. */
  commit: string | undefined;
  /** Until nothing is being compared. */
  isWaiting: boolean;
  isJson: boolean;
  /** Where the images of the changes go; undefined when nobody wants them. */
  imagesDirectory: string | undefined;
}

const parseCommit = (commit: string | undefined): string | undefined => {
  if (commit !== undefined && !/^[\da-f]{7,40}$/i.test(commit)) {
    throw new TypeError("--commit must be a commit, as 7 to 40 hex digits");
  }
  return commit;
};

const parseImages = (directory: string | undefined): string | undefined => {
  if (directory === "") throw new TypeError("--images must be a directory");
  return directory;
};

export const statusDefinition: CommandDefinition<StatusCommand> = {
  summary: "Tells what to fix and to review, to a person or to an agent",
  usage: `Usage: reviewtools status [options]

Reads what the reports of a commit say: limits passed, failed tests, uncovered
lines, stories that changed, and what reviewers asked for. Needs neither a clean
tree nor the history.

Exits with 0 when everything passes, 1 when something is to fix, to review or
still being compared, 2 when the command is wrong.

Options:
  --commit <sha>
    The last one of the pull request in GitHub Actions, HEAD elsewhere.
  --wait
    Waits for the first report and until everything is compared, 15 minutes at
    most.
  --json
    Prints everything as JSON, for a program or an agent.
  --images <directory>
    Downloads the images of each story that changed: before, after, and their
    difference.

${environmentUsage}`,
  parse: (args) => {
    const { values } = parseArgs({
      args,
      options: {
        commit: { type: "string" },
        wait: { type: "boolean", default: false },
        json: { type: "boolean", default: false },
        images: { type: "string" },
      },
    });
    return {
      name: "status",
      commit: parseCommit(values.commit),
      isWaiting: values.wait,
      isJson: values.json,
      imagesDirectory: parseImages(values.images),
    };
  },
};
