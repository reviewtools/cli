import { mkdirSync, symlinkSync } from "node:fs";
import { join } from "node:path";
import { afterEach, beforeEach, expect, test } from "vitest";
import type { TestRepository } from "../testing/createTestRepository.ts";
import { createTestRepository } from "../testing/createTestRepository.ts";
import { readInstalledPackages } from "./readInstalledPackages.ts";

let repository: TestRepository;

/** Resolves to the size of its package.json. */
const install = (path: string, manifest: object): number => {
  const content = JSON.stringify(manifest);
  repository.write(`${path}/package.json`, content);
  return content.length;
};

const read = (name: string, version: string) =>
  readInstalledPackages({
    directory: repository.cwd,
    packages: [{ name, version, isDirect: false }],
  });

beforeEach(() => {
  repository = createTestRepository();
});

afterEach(() => {
  repository.remove();
});

test("measures a package without those it holds, nor what it links to", async () => {
  const size = install("node_modules/a", { version: "1.0.0", license: "MIT" });
  repository.write("node_modules/a/dist/index.js", "12345");
  repository.write("elsewhere/large.js", "1".repeat(1000));
  symlinkSync(
    join(repository.cwd, "elsewhere"),
    join(repository.cwd, "node_modules/a/linked"),
  );
  const nestedSize = install("node_modules/a/node_modules/@scope/b", {
    version: "2.0.0",
    licenses: [{ type: "MIT" }, { type: "Apache-2.0" }],
  });
  install("node_modules/@scope/b", { version: "1.0.0" });
  expect(await read("a", "1.0.0")).toEqual([
    {
      name: "a",
      version: "1.0.0",
      isDirect: false,
      bytes: size + 5,
      license: "MIT",
    },
  ]);
  expect(await read("@scope/b", "2.0.0")).toMatchObject([
    { bytes: nestedSize, license: "MIT OR Apache-2.0" },
  ]);
});

test("finds a package where pnpm keeps it", async () => {
  const size = install(
    "node_modules/.pnpm/@scope+b@1.0.0_react@19.0.0/node_modules/@scope/b",
    { version: "1.0.0" },
  );
  expect(await read("@scope/b", "1.0.0")).toMatchObject([{ bytes: size }]);
});

test("follows the link of a package itself", async () => {
  const size = install("store/a", { version: "1.0.0" });
  mkdirSync(join(repository.cwd, "node_modules"));
  symlinkSync(
    join(repository.cwd, "store/a"),
    join(repository.cwd, "node_modules/a"),
  );
  expect(await read("a", "1.0.0")).toMatchObject([{ bytes: size }]);
});

test("says nothing of what is not installed", async () => {
  install("node_modules/a", { version: "2.0.0" });
  const missing = [{ name: "a", version: "1.0.0", isDirect: false }];
  expect(await read("a", "1.0.0")).toEqual(missing);
});
