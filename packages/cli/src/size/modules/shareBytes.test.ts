import { expect, test } from "vitest";
import { shareBytes } from "./shareBytes.ts";

test("each byte belongs to the segment it follows", () => {
  const content = "var a;b();\nc();\nend";
  const shares = shareBytes(content, [
    [
      { column: 4, source: "a.ts" },
      { column: 6, source: "b.ts" },
    ],
    [{ column: 0, source: "a.ts" }],
  ]);
  expect([...shares]).toEqual([
    [undefined, 4 + 3],
    ["a.ts", 2 + 5],
    ["b.ts", 5],
  ]);
  expect([...shares.values()].reduce((a, b) => a + b)).toBe(content.length);
});

test("counts bytes, where the map counts characters", () => {
  expect([
    ...shareBytes('"é";x', [
      [
        { column: 0, source: "a.ts" },
        { column: 4, source: "b.ts" },
      ],
    ]),
  ]).toEqual([
    ["a.ts", 5],
    ["b.ts", 1],
  ]);
});
