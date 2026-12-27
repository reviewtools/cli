import { expect, test } from "vitest";
import { getImageName } from "./getImageName.ts";

const getName = (storyId: string, project = "ui"): string =>
  getImageName({ project, storyId, variantKey: "light-mobile" });

test("says which story it is", () => {
  expect(getName("ui-button--preview")).toBe(
    "ui--ui-button--preview--light-mobile",
  );
});

test.each([
  "../../etc/passwd",
  String.raw`..\..\windows`,
  'a:b*?"<>|',
  "nul\0byte",
  "line\nbreak",
  "é".repeat(300),
  "a".repeat(300),
])("%j is safe on any file system", (storyId) => {
  const name = getName(storyId);
  expect(name).toMatch(/^[\w-]+\.[\da-f]{10}$/);
  expect(name.length).toBeLessThan(200);
});

test("two stories never share a name", () => {
  const names = [
    getName("button"),
    getName("Button"),
    getName("BUTTON"),
    getName("a/b"),
    getName("a_b"),
    getName("a.b"),
    getName(`${"a".repeat(300)}b`),
    getName(`${"a".repeat(300)}c`),
    getName("b--c", "a"),
    getName("c", "a--b"),
    getName("button", "@scope/ui"),
  ];
  expect(new Set(names.map((name) => name.toLowerCase())).size).toBe(
    names.length,
  );
});
