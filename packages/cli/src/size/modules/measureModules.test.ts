import { afterEach, beforeEach, expect, test } from "vitest";
import type { TestRepository } from "../../testing/createTestRepository.ts";
import { createTestRepository } from "../../testing/createTestRepository.ts";
import { measureModules } from "./measureModules.ts";

/** The first 10 characters are of the project, the 30 after of a package. */
const content = "a".repeat(10) + "b".repeat(30);
const map = JSON.stringify({
  version: 3,
  sources: ["../src/a.ts", "../node_modules/b/index.js"],
  sourcesContent: ["const secret = 1;", ""],
  mappings: "AAAA,UCAA",
});

let repository: TestRepository;

const measure = async (...files: [path: string, size: number][]) =>
  Object.fromEntries(
    await measureModules({
      cwd: repository.cwd,
      files: files.map(([path, size]) => ({ path, size })),
    }),
  );

beforeEach(() => {
  repository = createTestRepository();
});

afterEach(() => {
  repository.remove();
});

test("shares out the compressed size, files added up", async () => {
  repository.write("dist/a.js", content);
  repository.write("dist/a.js.map", map);
  repository.write("dist/b.mjs", content);
  repository.write("dist/b.mjs.map", map);
  repository.write("dist/none.cjs", content);
  repository.write("dist/style.css", "a{}");
  expect(
    await measure(
      ["dist/a.js", 21],
      ["dist/b.mjs", 40],
      ["dist/none.cjs", 5],
      ["dist/style.css", 3],
    ),
  ).toEqual({ "src/": 15, b: 46, "(not mapped)": 5 });
});

test.each([
  [
    "inline",
    `data:application/json;charset=utf-8;base64,${Buffer.from(map).toString("base64")}`,
  ],
  ["escaped", `data:application/json,${encodeURIComponent(map)}`],
  ["elsewhere", "maps/a.map?v=1"],
])("reads a map that is %s", async (_, url) => {
  repository.write("dist/maps/a.map", map.replaceAll("../", "../../"));
  repository.write("dist/a.js", `${content}\n//# sourceMappingURL=${url}\n`);
  expect(await measure(["dist/a.js", 1000])).toMatchObject({
    "src/": expect.any(Number) as number,
    b: expect.any(Number) as number,
  });
});

test.each([
  ["https://example.com/a.js.map"],
  ["//example.com/a.js.map"],
  ["gone.js.map"],
])("without a map to read, says how to get one: %s", async (url) => {
  repository.write("dist/a.js", `${content}\n//# sourceMappingURL=${url}`);
  await expect(measure(["dist/a.js", 40])).rejects.toThrow(
    "No source map beside the JavaScript files: --modules reads them.",
  );
});

test("says which map cannot be read", async () => {
  repository.write("dist/a.js", content);
  repository.write("dist/a.js.map", "<html>");
  await expect(measure(["dist/a.js", 40])).rejects.toThrow(
    /^Cannot read the source map of .*dist\/a\.js$/,
  );
});

test("is about JavaScript", async () => {
  await expect(measure(["dist/style.css", 3])).rejects.toThrow(
    "No .js, .mjs or .cjs file: --modules is about them",
  );
});
