import { expect, test } from "vitest";
import { isProjectName } from "./report.ts";

test.each([
  ["ui", true],
  ["@scope/design-system", true],
  ["../secret", false],
  ["with space", false],
  ["", false],
  ["a".repeat(101), false],
  [undefined, false],
])("%j is a project name: %s", (name, expected) => {
  expect(isProjectName(name)).toBe(expected);
});
