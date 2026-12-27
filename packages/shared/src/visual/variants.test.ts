import { expect, test } from "vitest";
import { getVariantKey } from "./variants.ts";

test.each([
  ["light-mobile", { mode: "light", viewport: "mobile" }],
  ["dark-desktop", { mode: "dark", viewport: "desktop" }],
  ["light-375x667", { mode: "light", viewport: { width: 375, height: 667 } }],
] as const)("%s names a variant", (key, variant) => {
  expect(getVariantKey(variant)).toBe(key);
});
