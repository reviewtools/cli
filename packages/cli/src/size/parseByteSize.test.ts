import { expect, test } from "vitest";
import { parseByteSize } from "./parseByteSize.ts";

test.each([
  ["500", 500],
  ["0", 0],
  ["300kB", 300_000],
  ["300 KB", 300_000],
  ["1.5MB", 1_500_000],
  ["1.0005kB", 1001],
  ["2gb", 2_000_000_000],
])("%s is %d bytes", (value, expected) => {
  expect(parseByteSize(value)).toBe(expected);
});

test.each(["", "kB", "-1kB", "1,5MB", "1KiB", "1e3", "constructor"])(
  "%j is not a size",
  (value) => {
    expect(parseByteSize(value)).toBe(undefined);
  },
);
