import { expect, test } from "vitest";
import { roundShares } from "./roundShares.ts";

test("whole bytes still add up to the total", () => {
  const shares = new Map([
    ["a", 10 / 3],
    ["b", 10 / 3],
    ["c", 2.9],
    ["d", 10 / 3 - 2.9],
  ]);
  expect([...roundShares(shares, 10)]).toEqual([
    ["a", 3],
    ["b", 3],
    ["c", 3],
    ["d", 1],
  ]);
});
