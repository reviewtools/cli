import { beforeEach, expect, test, vi } from "vitest";
import { LimitReachedError } from "./LimitReachedError.ts";
import { tellLimitReached } from "./tellLimitReached.ts";

beforeEach(() => {
  vi.spyOn(console, "warn").mockImplementation(() => {});
});

const getWarnings = (): unknown[][] => vi.mocked(console.warn).mock.calls;

test("says what the server answered", () => {
  tellLimitReached({ error: new LimitReachedError("come back"), env: {} });
  expect(getWarnings()).toEqual([["Not sent: come back"]]);
});

test("is an annotation in GitHub Actions, on one line", () => {
  tellLimitReached({
    error: new LimitReachedError("100%\n::error::no"),
    env: { GITHUB_ACTIONS: "true" },
  });
  expect(getWarnings()).toEqual([
    ["::warning title=reviewtools::Not sent: 100%25%0A::error::no"],
  ]);
});
