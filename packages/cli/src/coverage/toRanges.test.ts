import { expect, test } from "vitest";
import { toRanges } from "./toRanges.ts";

test("lines that follow each other are a range", () => {
  expect(toRanges([10, 3, 1, 2, 11])).toEqual([
    [1, 3],
    [10, 11],
  ]);
});
