import { execFileSync } from "node:child_process";

export interface Git {
  run: (...args: string[]) => string;
  /** Undefined when git fails. */
  tryRun: (...args: string[]) => string | undefined;
}

export const createGit = (cwd: string): Git => {
  const run = (...args: string[]): string =>
    execFileSync("git", args, {
      cwd,
      encoding: "utf8",
      stdio: ["ignore", "pipe", "ignore"],
      // A diff may be large.
      maxBuffer: Number.POSITIVE_INFINITY,
    }).trim();
  return {
    run,
    tryRun: (...args) => {
      try {
        return run(...args);
      } catch {
        return undefined;
      }
    },
  };
};
