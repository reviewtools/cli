import { basename, dirname } from "node:path";
import type { PackageVersion } from "@reviewtools/shared";
import { CliError } from "../CliError.ts";
import type { Git } from "../git/createGit.ts";
import { createGit } from "../git/createGit.ts";
import type { RequestedPackages } from "./lockfiles/LockfileParser.ts";
import { getLockfileParser } from "./lockfiles/lockfileParsers.ts";

interface ReadLockedPackagesParams {
  /** Absolute. */
  lockfile: string;
  commit: string;
}

/** Of the package.json files of a commit, those under the lockfile. */
const readRequested = (git: Git, commit: string): RequestedPackages[] =>
  git
    .run("ls-tree", "-r", "-z", "--name-only", commit)
    .split("\0")
    .filter(
      (path) =>
        basename(path) === "package.json" && !path.includes("node_modules/"),
    )
    .map((path) => {
      try {
        const manifest = JSON.parse(
          git.run("show", `${commit}:./${path}`),
        ) as Record<string, RequestedPackages | undefined>;
        return {
          ...manifest.dependencies,
          ...manifest.devDependencies,
          ...manifest.optionalDependencies,
        };
      } catch {
        // A template, or a fixture of a test.
        return {};
      }
    });

/** Undefined when the commit does not have the lockfile. */
export const readLockedPackages = ({
  lockfile,
  commit,
}: ReadLockedPackagesParams): PackageVersion[] | undefined => {
  const name = basename(lockfile);
  const git = createGit(dirname(lockfile));
  const content = git.tryRun("show", `${commit}:./${name}`);
  const parse = getLockfileParser(name);
  if (content === undefined || !parse) return undefined;
  try {
    return parse(content, () => readRequested(git, commit));
  } catch (error) {
    throw new CliError(
      `Cannot read ${name} of the commit ${commit.slice(0, 7)}: ${(error as Error).message}`,
      { cause: error },
    );
  }
};
