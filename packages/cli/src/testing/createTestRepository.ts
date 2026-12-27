import { execFileSync } from "node:child_process";
import {
  mkdirSync,
  mkdtempSync,
  realpathSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";

export interface TestRepository {
  cwd: string;
  git: (...args: string[]) => string;
  write: (path: string, content: string) => void;
  /** Writes the files, and resolves to the commit that holds them. */
  commit: (files: Record<string, string>) => string;
  /**
   * As a GitHub Actions run of the pull request 12, on the merge of the current
   * branch into main. Returns the environment of the run.
   */
  checkOutPullRequest: () => NodeJS.ProcessEnv;
  remove: () => void;
}

/** A git repository in a temporary directory, on the branch main. */
export const createTestRepository = (): TestRepository => {
  const cwd = realpathSync(mkdtempSync(join(tmpdir(), "reviewtools-")));
  const git = (...args: string[]): string =>
    execFileSync(
      "git",
      ["-c", "user.name=test", "-c", "user.email=test@example.com", ...args],
      // Neither the hooks nor the signing key of the machine.
      { cwd, encoding: "utf8", env: { ...process.env, GIT_CONFIG_GLOBAL: "" } },
    ).trim();
  const write = (path: string, content: string): void => {
    mkdirSync(dirname(join(cwd, path)), { recursive: true });
    writeFileSync(join(cwd, path), content);
  };
  git("init", "-q", "-b", "main");
  return {
    cwd,
    git,
    write,
    commit: (files) => {
      for (const [path, content] of Object.entries(files)) write(path, content);
      git("add", ".");
      git("commit", "-qm", Object.keys(files).join(" "));
      return git("rev-parse", "HEAD");
    },
    checkOutPullRequest: () => {
      const head = git("rev-parse", "HEAD");
      const ref = git("branch", "--show-current");
      git("switch", "-q", "--detach", "main");
      git("merge", "-q", "--no-ff", "-m", "merge", ref);
      write(
        ".git/event.json",
        JSON.stringify({
          pull_request: {
            number: 12,
            head: { sha: head, ref },
            base: { ref: "main" },
          },
        }),
      );
      return { GITHUB_EVENT_PATH: join(cwd, ".git/event.json") };
    },
    remove: () => rmSync(cwd, { recursive: true }),
  };
};
