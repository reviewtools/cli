import { expect, test } from "vitest";
import { decodeMappings } from "./decodeMappings.ts";

test("follows the columns and the sources, relative to the ones before", () => {
  // Columns 0, 4 and 2; sources 0, 1 and 0: a change may go back.
  expect(decodeMappings("AAAA,ICAA;EDAA")).toEqual([
    [
      { column: 0, source: 0 },
      { column: 4, source: 1 },
    ],
    [{ column: 2, source: 0 }],
  ]);
});

test("reads numbers of several digits", () => {
  // 16 takes two digits, 1000 too, and -1000 as many.
  expect(decodeMappings("gBAAA,w+BCAA")).toEqual([
    [
      { column: 16, source: 0 },
      { column: 1016, source: 1 },
    ],
  ]);
});

test("a segment of one field comes from no source", () => {
  expect(decodeMappings("AAAA,E,EAAA")).toEqual([
    [
      { column: 0, source: 0 },
      { column: 2, source: undefined },
      { column: 4, source: 0 },
    ],
  ]);
});

test("a segment of the same source as the one before is left out", () => {
  expect(decodeMappings("AAAA,EAAE,EAAE;;AAAA")).toEqual([
    [{ column: 0, source: 0 }],
    [],
    [{ column: 0, source: 0 }],
  ]);
});

test("refuses what is not one", () => {
  expect(() => decodeMappings("AA!A")).toThrow("Not the mappings of a map");
});
