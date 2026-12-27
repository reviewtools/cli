import { expect, test } from "vitest";
import { limitChanges } from "./limitChanges.ts";

const none = {
  added: [],
  removed: [],
  changed: [],
  duplicated: [],
  vulnerabilities: [],
};

test("keeps the start of each list, and counts the rest", () => {
  const packages = Array.from({ length: 130 }, (_, index) => ({
    name: `package-${index}`,
    version: "1.0.0",
    isDirect: false,
  }));
  const limited = limitChanges({
    ...none,
    added: packages,
    removed: packages.slice(0, 101),
  });
  expect(limited).toMatchObject({ kind: "dependencies", omitted: 31 });
  expect(limited.added).toEqual(packages.slice(0, 100));
});

test("never more than a report may weigh", () => {
  const limited = limitChanges({
    ...none,
    duplicated: Array.from({ length: 100 }, (_, index) => ({
      name: `package-${index}`,
      versions: Array.from({ length: 50 }, () => "1".repeat(100)),
    })),
  });
  expect(JSON.stringify(limited).length).toBeLessThanOrEqual(200_000);
  expect(limited.omitted).toBe(100 - limited.duplicated.length);
});
