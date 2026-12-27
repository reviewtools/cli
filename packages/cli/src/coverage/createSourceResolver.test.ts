import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { afterAll, beforeAll, expect, test } from "vitest";
import { createSourceResolver } from "./createSourceResolver.ts";

let parent: string;
let root: string;

beforeAll(() => {
  parent = mkdtempSync(join(tmpdir(), "reviewtools-sources-"));
  root = join(parent, "repository");
  for (const path of [
    "repository/packages/api/src/a.ts",
    "repository/packages/api/coverage/lcov.info",
    "repository/shared.ts",
    "outside.ts",
    "artifact/lcov.info",
  ]) {
    mkdirSync(dirname(join(parent, path)), { recursive: true });
    writeFileSync(join(parent, path), "");
  }
});

afterAll(() => {
  rmSync(parent, { recursive: true });
});

const resolve = (
  source: string,
  { cwd = ".", lcov = "repository/packages/api/coverage/lcov.info" } = {},
): string | undefined =>
  createSourceResolver({ cwd: join(root, cwd), root })({
    source,
    lcovPath: join(parent, lcov),
  });

test("a path may be from the root, or from a directory above the report", () => {
  expect(resolve("packages/api/src/a.ts")).toBe("packages/api/src/a.ts");
  expect(resolve("src/a.ts")).toBe("packages/api/src/a.ts");
});

test("a path may be from where the command runs", () => {
  expect(
    resolve("src/a.ts", { cwd: "packages/api", lcov: "artifact/lcov.info" }),
  ).toBe("packages/api/src/a.ts");
});

test("a path may be absolute", () => {
  expect(resolve(join(root, "shared.ts"))).toBe("shared.ts");
});

test("what is not a file of the repository is not known", () => {
  expect(resolve("missing.ts")).toBe(undefined);
  expect(resolve("src")).toBe(undefined);
  expect(resolve("../outside.ts")).toBe(undefined);
});
