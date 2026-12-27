import { existsSync } from "node:fs";
import { basename, resolve } from "node:path";
import { CliError } from "../CliError.ts";
import {
  getLockfileParser,
  lockfileNames,
} from "./lockfiles/lockfileParsers.ts";

interface FindLockfileParams {
  cwd: string;
  /** The path given to the command. */
  lockfile: string | undefined;
}

/** Its absolute path: the one given, or the only one here. */
export const findLockfile = ({ cwd, lockfile }: FindLockfileParams): string => {
  if (lockfile !== undefined) {
    if (!getLockfileParser(basename(lockfile))) {
      throw new CliError(
        `Cannot read ${lockfile}: --lockfile must be one of ${lockfileNames.join(", ")}`,
      );
    }
    return resolve(cwd, lockfile);
  }
  const [found, ...others] = lockfileNames.filter((name) =>
    existsSync(resolve(cwd, name)),
  );
  if (found === undefined) {
    throw new CliError(
      `No lockfile here: ${lockfileNames.join(", ")} are supported. Give its path with --lockfile.`,
    );
  }
  if (others.length > 0) {
    throw new CliError(
      `Several lockfiles here: choose one of ${[found, ...others].join(", ")} with --lockfile`,
    );
  }
  return resolve(cwd, found);
};
