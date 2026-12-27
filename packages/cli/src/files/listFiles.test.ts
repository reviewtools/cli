import {
  mkdirSync,
  mkdtempSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join, relative } from "node:path";
import { afterAll, beforeAll, expect, test } from "vitest";
import { listFiles } from "./listFiles.ts";

let cwd: string;

beforeAll(() => {
  cwd = mkdtempSync(join(tmpdir(), "reviewtools-files-"));
  mkdirSync(join(cwd, "dist/[locale]"), { recursive: true });
  for (const path of ["dist/a.js", "dist/b.css", "dist/[locale]/page.js"]) {
    writeFileSync(join(cwd, path), path);
  }
  symlinkSync("a.js", join(cwd, "dist/link.js"));
  symlinkSync("../dist", join(cwd, "dist/loop"));
});

afterAll(() => {
  rmSync(cwd, { recursive: true });
});

test.each([
  [["dist"], ["dist/[locale]/page.js", "dist/a.js", "dist/b.css"]],
  [["dist/*.js"], ["dist/a.js"]],
  [["dist/**/*.js"], ["dist/[locale]/page.js", "dist/a.js"]],
  [["dist/[locale]"], ["dist/[locale]/page.js"]],
  [
    ["dist/a.js", "dist/*", "dist", "./dist/a.js"],
    ["dist/[locale]/page.js", "dist/a.js", "dist/b.css"],
  ],
])("%j gives each file once, without the links", async (patterns, expected) => {
  const files = await listFiles({ cwd, patterns });
  expect(files.map((path) => relative(cwd, path)).toSorted()).toEqual(expected);
});

test("no file at all is an error", async () => {
  await expect(listFiles({ cwd, patterns: ["build", "*.js"] })).rejects.toThrow(
    "No file found: build *.js",
  );
});
