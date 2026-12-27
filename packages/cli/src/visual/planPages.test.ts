import { expect, test } from "vitest";
import type { CapturableStory } from "@reviewtools/shared";
import { planPages } from "./planPages.ts";

const story = (
  id: string,
  overrides: Partial<CapturableStory> = {},
): CapturableStory => ({
  id,
  title: "UI/Button",
  name: id,
  treatment: "capture",
  viewport: undefined,
  modes: undefined,
  ...overrides,
});

const describePlan = (params: Parameters<typeof planPages>[0]): string[] =>
  planPages(params).map(
    ({ variant: { mode, viewport }, stories }) =>
      `${mode}-${viewport}: ${stories.map(({ id }) => id).join(" ")}`,
  );

test("light alone opens no dark page", () => {
  expect(
    describePlan({
      stories: [story("one"), story("two"), story("three")],
      modes: ["light"],
      maxPages: 4,
    }),
  ).toEqual([
    "light-mobile: one three",
    "light-mobile: two",
    "light-desktop: one three",
    "light-desktop: two",
  ]);
});

test("a story asks for its own modes, whatever the project", () => {
  expect(
    describePlan({
      stories: [story("one"), story("theme", { modes: ["light", "dark"] })],
      modes: ["light"],
      maxPages: 4,
    }),
  ).toEqual([
    "light-mobile: one theme",
    "light-desktop: one theme",
    "dark-mobile: theme",
    "dark-desktop: theme",
  ]);
});

test("a story with its own size is captured once per mode", () => {
  expect(
    describePlan({
      stories: [story("phone", { viewport: { width: 375, height: 667 } })],
      modes: ["light", "dark"],
      maxPages: 8,
    }),
  ).toEqual(["light-mobile: phone", "dark-mobile: phone"]);
});

test("a test is played once, and a story left out never", () => {
  expect(
    describePlan({
      stories: [
        story("one"),
        story("test", { treatment: "check" }),
        story("out", { treatment: "skip" }),
      ],
      modes: ["light", "dark"],
      maxPages: 4,
    }),
  ).toEqual([
    "light-mobile: one",
    "light-desktop: one test",
    "dark-mobile: one",
    "dark-desktop: one",
  ]);
});

test("nothing to capture opens nothing", () => {
  expect(planPages({ stories: [], modes: ["light"], maxPages: 4 })).toEqual([]);
});
