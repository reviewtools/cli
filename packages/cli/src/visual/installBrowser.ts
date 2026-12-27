import { spawnSync } from "node:child_process";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";

interface InstallBrowserParams {
  /** The libraries a bare Linux lacks too: it asks for root. */
  withDeps: boolean;
}

/**
 * The browser of the Playwright the CLI comes with, whatever the version a
 * project has of its own: `npx playwright install` would install that one's.
 * Resolves to the exit code.
 */
export const installBrowser = ({ withDeps }: InstallBrowserParams): number => {
  const require = createRequire(import.meta.url);
  const directory = dirname(require.resolve("playwright/package.json"));
  const { status } = spawnSync(
    process.execPath,
    [
      join(directory, "cli.js"),
      "install",
      ...(withDeps ? ["--with-deps"] : []),
      "--only-shell",
      "chromium",
    ],
    { stdio: "inherit" },
  );
  return status ?? 1;
};
