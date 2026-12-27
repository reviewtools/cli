import { afterEach, beforeEach, expect, test } from "vitest";
import type { TestRepository } from "../testing/createTestRepository.ts";
import { createTestRepository } from "../testing/createTestRepository.ts";
import { loadTypeScript } from "./loadTypeScript.ts";

let repository: TestRepository;

const install = (manifest: object): void =>
  repository.write(
    "node_modules/typescript/package.json",
    JSON.stringify({ name: "typescript", ...manifest }),
  );

beforeEach(() => {
  repository = createTestRepository();
});

afterEach(() => {
  repository.remove();
});

test("parses with the one of the project, here of version 5", async () => {
  install({ version: "5.9.3", main: "./typescript.js" });
  repository.write(
    "node_modules/typescript/typescript.js",
    `module.exports = {
  SyntaxKind: { Identifier: 80 },
  ScriptTarget: { Latest: 99 },
  createSourceFile: (path, text, target) => ({ statements: [{ kind: 80, text: path + text + target }] }),
};`,
  );
  const { kinds, parse, close } = await loadTypeScript(repository.cwd);
  expect(kinds.Identifier).toBe(80);
  expect(parse("a.d.ts", ":")).toEqual([{ kind: 80, text: "a.d.ts:99" }]);
  close();
});

test("says when its version cannot be used", async () => {
  install({
    version: "7.0.2",
    exports: { "./package.json": "./package.json" },
  });
  await expect(loadTypeScript(repository.cwd)).rejects.toThrow(
    "TypeScript 7.0.2 cannot be used by another program: install version 5, 6, or 7.1 or later",
  );
});
