import { parseArgs } from "node:util";
import type { CommandDefinition } from "../command/CommandDefinition.ts";
import { environmentUsage } from "../command/environmentUsage.ts";
import type { ProjectCommand } from "../command/projectOptions.ts";
import {
  parseProject,
  projectOptions,
  projectUsage,
} from "../command/projectOptions.ts";
import type { StorybookCommand } from "./parseStorybookSource.ts";
import {
  modesUsage,
  parseStorybook,
  storybookOptions,
  storybookUsage,
} from "./parseStorybookSource.ts";

export interface VisualCommand extends ProjectCommand, StorybookCommand {
  name: "visual";
  /** Without the stories that are played and not compared. */
  capturesOnly: boolean;
}

export const visualDefinition: CommandDefinition<VisualCommand> = {
  summary: "Captures the stories of a Storybook, to be compared",
  usage: `Usage: reviewtools visual <storybook> --project <name> [options]

Captures every story and sends the images, to be compared with those of the base
branch.

${storybookUsage}

Options:
${projectUsage}
${modesUsage}
  --captures-only
    Leaves out the stories that are never compared, when another job already
    plays them. By default they are played, and reported when they fail.

${environmentUsage}`,
  parse: (args) => {
    const { values } = parseArgs({
      args,
      options: {
        ...storybookOptions,
        ...projectOptions,
        "captures-only": { type: "boolean", default: false },
      },
    });
    return {
      name: "visual",
      ...parseStorybook(values),
      ...parseProject(values),
      capturesOnly: values["captures-only"],
    };
  },
};
