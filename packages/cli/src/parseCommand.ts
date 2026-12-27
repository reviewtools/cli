import type { CommandDefinition } from "./command/CommandDefinition.ts";
import type { ApiCommand } from "./declarations/parseApi.ts";
import { apiDefinition } from "./declarations/parseApi.ts";
import type { CommentCommand } from "./comment/parseComment.ts";
import { commentDefinition } from "./comment/parseComment.ts";
import type { CoverageCommand } from "./coverage/parseCoverage.ts";
import { coverageDefinition } from "./coverage/parseCoverage.ts";
import type { DependenciesCommand } from "./dependencies/parseDependencies.ts";
import { dependenciesDefinition } from "./dependencies/parseDependencies.ts";
import type { MetricsCommand } from "./metrics/parseMetrics.ts";
import { metricsDefinition } from "./metrics/parseMetrics.ts";
import type { SizeCommand } from "./size/parseSize.ts";
import { sizeDefinition } from "./size/parseSize.ts";
import type { StatusCommand } from "./status/parseStatus.ts";
import { statusDefinition } from "./status/parseStatus.ts";
import type { TestsCommand } from "./tests/parseTests.ts";
import { testsDefinition } from "./tests/parseTests.ts";
import type { InstallBrowserCommand } from "./visual/parseInstallBrowser.ts";
import { installBrowserDefinition } from "./visual/parseInstallBrowser.ts";
import type { VisualCommand } from "./visual/parseVisual.ts";
import { visualDefinition } from "./visual/parseVisual.ts";

export interface HelpCommand {
  name: "help";
  /** Of one command, or of all of them. */
  usage: string;
}

export interface VersionCommand {
  name: "version";
}

type RunnableCommand =
  | ApiCommand
  | CommentCommand
  | CoverageCommand
  | DependenciesCommand
  | InstallBrowserCommand
  | MetricsCommand
  | SizeCommand
  | StatusCommand
  | TestsCommand
  | VisualCommand;

export type Command = HelpCommand | RunnableCommand | VersionCommand;

export type ParsedCommand =
  | { ok: false; error: string; usage: string }
  | { ok: true; command: Command };

type CommandName = RunnableCommand["name"];

/** In the order the help lists them. */
const definitions: {
  readonly [Name in CommandName]: CommandDefinition<
    Extract<RunnableCommand, { name: Name }>
  >;
} = {
  visual: visualDefinition,
  size: sizeDefinition,
  dependencies: dependenciesDefinition,
  api: apiDefinition,
  coverage: coverageDefinition,
  tests: testsDefinition,
  metrics: metricsDefinition,
  comment: commentDefinition,
  status: statusDefinition,
  "install-browser": installBrowserDefinition,
};

const isCommandName = (name: string): name is CommandName =>
  Object.hasOwn(definitions, name);

const nameWidth = Math.max(
  ...Object.keys(definitions).map((name) => name.length),
);

export const usage = `Usage: reviewtools <command> [options]

Commands:
${Object.entries(definitions)
  .map(([name, { summary }]) => `  ${name.padEnd(nameWidth)}  ${summary}`)
  .join("\n")}

"reviewtools <command> --help" gives the options of a command, and
"reviewtools --version" the version of the CLI.`;

const isHelp = (arg: string | undefined): boolean =>
  arg === "--help" || arg === "-h";

export const parseCommand = ([name = "", ...args]: string[]): ParsedCommand => {
  if (name === "help" || isHelp(name)) {
    return { ok: true, command: { name: "help", usage } };
  }
  if (name === "--version" || name === "-v") {
    return { ok: true, command: { name: "version" } };
  }
  if (!isCommandName(name)) {
    return { ok: false, error: "Unknown command", usage };
  }
  const definition = definitions[name];
  if (args.some(isHelp)) {
    return { ok: true, command: { name: "help", usage: definition.usage } };
  }
  try {
    return { ok: true, command: definition.parse(args) };
  } catch (error) {
    return {
      ok: false,
      error: (error as Error).message,
      usage: definition.usage,
    };
  }
};
