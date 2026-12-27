import { expect, test } from "vitest";
import { parseSourceMap } from "./parseSourceMap.ts";

test("names the sources, from the root the map gives", () => {
  const map = {
    version: 3,
    sourceRoot: "../src",
    sources: ["a.ts", "webpack://app/b.ts", null],
    mappings: "AAAA,ECAA,ECAA",
  };
  expect(parseSourceMap(`)]}'\n${JSON.stringify(map)}`)).toEqual([
    [
      { column: 0, source: "../src/a.ts" },
      { column: 2, source: "webpack://app/b.ts" },
      { column: 4, source: undefined },
    ],
  ]);
});

test("joins the sections of a map of maps", () => {
  const section = (line: number, column: number, source: string) => ({
    offset: { line, column },
    map: { version: 3, sources: [source], mappings: "AAAA;EAAA" },
  });
  expect(
    parseSourceMap(
      JSON.stringify({
        version: 3,
        sections: [section(0, 0, "a.js"), section(1, 10, "b.js")],
      }),
    ),
  ).toEqual([
    [
      { column: 0, source: undefined },
      { column: 0, source: "a.js" },
    ],
    [
      { column: 2, source: "a.js" },
      { column: 10, source: undefined },
      { column: 10, source: "b.js" },
    ],
    [{ column: 2, source: "b.js" }],
  ]);
});

test.each([
  ["", "Unexpected end of JSON input"],
  ["{}", "No mappings"],
])("refuses %j", (json, error) => {
  expect(() => parseSourceMap(json)).toThrow(error);
});
