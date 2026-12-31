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

type PlanParams = Omit<Parameters<typeof planPages>[0], "capturesOnly">;

const describePlan = (params: PlanParams, capturesOnly = false): string[] =>
  planPages({ ...params, capturesOnly }).map(
    ({ mode, stories }) =>
      `${mode}: ${stories.map(({ story: { id }, viewport }) => `${id}-${viewport}`).join(" ")}`,
  );

test("light alone opens no dark page", () => {
  expect(
    describePlan({
      stories: [story("one"), story("two"), story("three")],
      modes: ["light"],
      maxPages: 4,
    }),
  ).toEqual([
    "light: one-mobile two-desktop",
    "light: two-mobile three-desktop",
    "light: three-mobile",
    "light: one-desktop",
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
    "light: one-mobile theme-desktop",
    "light: theme-mobile",
    "light: one-desktop",
    "dark: theme-mobile theme-desktop",
  ]);
});

test("a story with its own size is captured once per mode", () => {
  expect(
    describePlan({
      stories: [story("phone", { viewport: { width: 375, height: 667 } })],
      modes: ["light", "dark"],
      maxPages: 8,
    }),
  ).toEqual(["light: phone-mobile", "dark: phone-mobile"]);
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
    "light: one-mobile test-desktop",
    "light: one-desktop",
    "dark: one-mobile",
    "dark: one-desktop",
  ]);
});

test("captures only plays no test", () => {
  expect(
    describePlan(
      {
        stories: [story("one"), story("test", { treatment: "check" })],
        modes: ["light"],
        maxPages: 2,
      },
      true,
    ),
  ).toEqual(["light: one-mobile", "light: one-desktop"]);
});

test("the mode that plays the tests has more pages", () => {
  const plan = planPages({
    stories: [
      ...Array.from({ length: 10 }, (_, index) => story(`story-${index}`)),
      ...Array.from({ length: 40 }, (_, index) =>
        story(`test-${index}`, { treatment: "check" }),
      ),
    ],
    modes: ["light", "dark"],
    maxPages: 8,
    capturesOnly: false,
  });
  expect(plan.map(({ mode, stories }) => [mode, stories.length])).toEqual([
    ["light", 10],
    ["light", 10],
    ["light", 10],
    ["light", 10],
    ["light", 10],
    ["light", 10],
    ["dark", 10],
    ["dark", 10],
  ]);
});

test("nothing to capture opens nothing", () => {
  expect(describePlan({ stories: [], modes: ["light"], maxPages: 4 })).toEqual(
    [],
  );
});
