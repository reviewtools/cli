import { parseArgs } from "node:util";
import type { CommandDefinition } from "../command/CommandDefinition.ts";

export interface InstallBrowserCommand {
  name: "install-browser";
  withDeps: boolean;
}

export const installBrowserDefinition: CommandDefinition<InstallBrowserCommand> =
  {
    summary: "Installs the browser of visual",
    usage: `Usage: reviewtools install-browser [--with-deps]

Installs the browser the captures are made with.

Options:
  --with-deps
    Adds the system libraries it needs on Linux, as in a CI.`,
    parse: (args) => {
      const { values } = parseArgs({
        args,
        options: { "with-deps": { type: "boolean", default: false } },
      });
      return { name: "install-browser", withDeps: values["with-deps"] };
    },
  };
