import { expect, test } from "vitest";
import {
  describeCapturableStory,
  readStoryModes,
  readStoryTreatment,
  readStoryViewport,
} from "./storybookCapture.ts";

test.each([
  [undefined, "capture"],
  [{}, "capture"],
  [{ reviewtools: { exclude: true } }, "skip"],
  [{ reviewtools: { snapshot: false } }, "check"],
  [{ chromatic: { disableSnapshot: true } }, "check"],
  [{ chromatic: { delay: 300 } }, "capture"],
  // The parameter of reviewtools wins over the one of Chromatic.
  [
    { chromatic: { disableSnapshot: true }, reviewtools: { snapshot: true } },
    "capture",
  ],
  [
    { chromatic: { disableSnapshot: true }, reviewtools: { exclude: true } },
    "skip",
  ],
])("%j: %s", (parameters, expected) => {
  expect(readStoryTreatment(parameters)).toBe(expected);
});

test.each([
  [undefined, undefined],
  [{ reviewtools: { exclude: false } }, undefined],
  [{ reviewtools: { modes: ["dark"] } }, ["dark"]],
  [{ reviewtools: { modes: ["dark", "light"] } }, ["light", "dark"]],
  // Leaving a story out is what `exclude` is for.
  [{ reviewtools: { modes: [] } }, undefined],
  [{ reviewtools: { modes: ["sepia"] } }, undefined],
])("%j asks for the modes %j", (parameters, expected) => {
  expect(readStoryModes(parameters)).toEqual(expected);
});

const phone = { styles: { width: "375px", height: "667px" }, type: "mobile" };

test.each([
  ["no parameter", undefined, undefined, undefined],
  ["a list to choose from", { options: { phone } }, undefined, undefined],
  [
    "a global",
    { options: { phone } },
    { value: "phone", isRotated: false },
    { width: 375, height: 667 },
  ],
  [
    "a rotated one",
    { options: { phone } },
    { value: "phone", isRotated: true },
    { width: 667, height: 375 },
  ],
  [
    "a name alone",
    { options: { phone } },
    "phone",
    { width: 375, height: 667 },
  ],
  [
    "the parameter of older versions",
    { viewports: { phone }, defaultViewport: "phone" },
    undefined,
    { width: 375, height: 667 },
  ],
  [
    "one of Storybook",
    undefined,
    { value: "mobile1" },
    { width: 320, height: 568 },
  ],
  ["an unknown one", { options: { phone } }, { value: "tv" }, undefined],
  [
    "one that fills the screen",
    { options: { full: { styles: { width: "100%", height: "100%" } } } },
    { value: "full" },
    undefined,
  ],
])("reads the viewport of a story: %s", (_, parameter, global, expected) => {
  expect(
    readStoryViewport({
      parameters: { viewport: parameter },
      globals: { viewport: global },
    }),
  ).toEqual(expected);
});

test("a story is described from what the page handed over", () => {
  const story = { id: "ui-button--dark", title: "UI/Button", name: "Dark" };
  expect(
    describeCapturableStory({
      ...story,
      settings: JSON.stringify({
        parameters: { reviewtools: { modes: ["dark"] } },
        globals: { viewport: { value: "mobile1" } },
      }),
    }),
  ).toEqual({
    ...story,
    treatment: "capture",
    modes: ["dark"],
    viewport: { width: 320, height: 568 },
  });
  expect(
    describeCapturableStory({ ...story, settings: undefined }),
  ).toMatchObject({ treatment: "capture", modes: undefined });
});
