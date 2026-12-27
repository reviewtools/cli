import { expect, test } from "vitest";
import { limitExports } from "./limitExports.ts";

const create = (count: number, length: number) =>
  Array.from({ length: count }, (_, index) => ({
    name: `export${index}`,
    signature: "a".repeat(length),
  }));

test("a cut signature still shows a change past the cut", () => {
  const signature = `type A = ${"a".repeat(1200)}`;
  const [first, second, short] = limitExports([
    { name: "first", signature },
    { name: "second", signature: `${signature}b` },
    { name: "short", signature: "type B = 1" },
  ]).map((limited) => limited.signature);
  expect(first).toHaveLength(1000);
  expect(first).toMatch(/^type A = a+… sha256:[\da-f]{12}$/);
  expect(second).not.toBe(first);
  expect(short).toBe("type B = 1");
});

test("all of them fit in a report", () => {
  const limited = limitExports(create(1000, 900));
  expect(JSON.stringify(limited).length).toBeLessThanOrEqual(200_000);
  // Half, then half again.
  expect(limited[0]?.signature).toHaveLength(125);
});

test("refuses more than a report may hold", () => {
  expect(() => limitExports(create(1001, 10))).toThrow(
    "1001 exports, over the limit of 1000: give fewer entries, or send them apart, each with its own --project",
  );
});
