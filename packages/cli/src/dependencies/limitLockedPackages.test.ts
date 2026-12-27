import type { DependencyChanges } from "@reviewtools/shared";
import { expect, test } from "vitest";
import { limitLockedPackages } from "./limitLockedPackages.ts";

const duplicated = Array.from({ length: 600 }, (_, index) => ({
  name: `package-${index}`,
  versions: ["2.0.0", "1.0.0"],
}));

test("keeps the start of the lists, and counts the rest", () => {
  const limited = limitLockedPackages({ duplicated }, undefined);
  expect(limited.duplicated).toEqual(duplicated.slice(0, 500));
  expect(limited.omitted).toBe(100);
  expect(limited).not.toHaveProperty("vulnerabilities");
});

test("an audit that finds nothing is not a missing one", () => {
  expect(
    limitLockedPackages({ duplicated: [], vulnerabilities: [] }, undefined),
  ).toEqual({ duplicated: [], vulnerabilities: [], omitted: 0 });
});

test("leaves the room to what a pull request changes", () => {
  const changes: DependencyChanges = {
    kind: "dependencies",
    added: [{ name: "a".repeat(199_000), version: "1.0.0", isDirect: true }],
    removed: [],
    changed: [],
    duplicated: [],
    vulnerabilities: [],
    omitted: 0,
  };
  const limited = limitLockedPackages({ duplicated }, changes);
  expect(limited.duplicated.length).toBeLessThan(20);
  expect(limited.omitted).toBe(600 - limited.duplicated.length);
});
