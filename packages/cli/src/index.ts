#!/usr/bin/env node
import { readFileSync } from "node:fs";
import { CliError } from "./CliError.ts";
import { LimitReachedError } from "./LimitReachedError.ts";
import { runComment } from "./comment/runComment.ts";
import { runCoverage } from "./coverage/runCoverage.ts";
import { runDependencies } from "./dependencies/runDependencies.ts";
import { runApi } from "./declarations/runApi.ts";
import { runMetrics } from "./metrics/runMetrics.ts";
import type { Command } from "./parseCommand.ts";
import { parseCommand } from "./parseCommand.ts";
import { runSize } from "./size/runSize.ts";
import { runStatus } from "./status/runStatus.ts";
import { tellLimitReached } from "./tellLimitReached.ts";
import { runTests } from "./tests/runTests.ts";

/** Resolves to the exit code. What needs a browser is loaded when it is used. */
const runCommand = async (command: Command): Promise<number> => {
  const context = { cwd: process.cwd(), env: process.env };
  switch (command.name) {
    case "help": {
      console.log(command.usage);
      return 0;
    }
    case "version": {
      const { version } = JSON.parse(
        readFileSync(new URL("../package.json", import.meta.url), "utf8"),
      ) as { version: string };
      console.log(version);
      return 0;
    }
    case "size": {
      await runSize({ ...command, ...context });
      return 0;
    }
    case "dependencies": {
      await runDependencies({ ...command, ...context });
      return 0;
    }
    case "api": {
      await runApi({ ...command, ...context });
      return 0;
    }
    case "coverage": {
      await runCoverage({ ...command, ...context });
      return 0;
    }
    case "tests": {
      await runTests({ ...command, ...context });
      return 0;
    }
    case "metrics": {
      await runMetrics({ ...command, ...context });
      return 0;
    }
    case "comment": {
      await runComment({ ...command, ...context, stdin: process.stdin });
      return 0;
    }
    case "status": {
      return runStatus({ ...command, ...context });
    }
    case "visual": {
      const { runVisual } = await import("./visual/runVisual.ts");
      await runVisual({ ...command, ...context });
      return 0;
    }
    case "install-browser": {
      const { installBrowser } = await import("./visual/installBrowser.ts");
      return installBrowser(command);
    }
  }
};

const parsed = parseCommand(process.argv.slice(2));

if (parsed.ok) {
  try {
    process.exitCode = await runCommand(parsed.command);
  } catch (error) {
    if (error instanceof LimitReachedError) {
      tellLimitReached({ error, env: process.env });
    } else if (error instanceof CliError) {
      console.error(error.message);
      process.exitCode = 1;
    } else {
      throw error;
    }
  }
} else {
  console.error(`${parsed.error}\n\n${parsed.usage}`);
  process.exitCode = 2;
}
