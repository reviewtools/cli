import { parseArgs } from "node:util";
import { isProjectName, metricTools } from "@reviewtools/shared";
import type { CommandDefinition } from "../command/CommandDefinition.ts";
import { environmentUsage } from "../command/environmentUsage.ts";
import type { ReportSelection, ReportTool } from "./selectReports.ts";

export interface StatusCommand {
  name: "status";
  /** Its first digits at least; the current one when it is not given. */
  commit: string | undefined;
  /** Until nothing is being compared. */
  isWaiting: boolean;
  isJson: boolean;
  /** Where the images of the changes go; undefined when nobody wants them. */
  imagesDirectory: string | undefined;
  selection: ReportSelection;
}

const tools: readonly ReportTool[] = ["visual", ...metricTools];

const parseTool = (name: string | undefined): ReportTool | undefined => {
  const tool = tools.find((known) => known === name);
  if (name !== undefined && tool === undefined) {
    throw new TypeError(`--tool must be one of ${tools.join(", ")}`);
  }
  return tool;
};

const parseSelection = ({
  tool: toolName,
  project,
  story: stories = [],
}: {
  tool?: string;
  project?: string;
  story?: string[];
}): ReportSelection => {
  const tool = parseTool(toolName);
  if (project !== undefined && !isProjectName(project)) {
    throw new TypeError("--project must be the name of a project");
  }
  if (stories.includes("")) throw new TypeError("--story must be an id");
  if (stories.length > 0 && tool !== undefined && tool !== "visual") {
    throw new TypeError("--story goes with the tool visual");
  }
  return { tool, project, stories };
};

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
  --tool <name>
    Only the reports of a tool: ${tools.join(", ")}.
  --project <name>
    Only the reports of a project.
  --story <id>
    Only this story, in all its variants: the \`storyId\` of a change. Can be
    given several times. With --images, only its images are downloaded.

With one of these three, the exit code and --wait are about these reports alone.

Examples:
  reviewtools status --json
  reviewtools status --tool api --project library --json
  reviewtools status --story ui-button--default --images .reviewtools --json

${environmentUsage}`,
  parse: (args) => {
    const { values } = parseArgs({
      args,
      options: {
        commit: { type: "string" },
        wait: { type: "boolean", default: false },
        json: { type: "boolean", default: false },
        images: { type: "string" },
        tool: { type: "string" },
        project: { type: "string" },
        story: { type: "string", multiple: true },
      },
    });
    return {
      name: "status",
      commit: parseCommit(values.commit),
      isWaiting: values.wait,
      isJson: values.json,
      imagesDirectory: parseImages(values.images),
      selection: parseSelection(values),
    };
  },
};
