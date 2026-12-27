import { expect, test } from "vitest";
import { describeFailures } from "./describeFailures.ts";

test("a story that fails the same way everywhere is said once", () => {
  const story = { storyId: "ui-modal--open" };
  const error = "Unable to find a dialog";
  expect(
    describeFailures([
      { ...story, variantKey: "light-mobile", error },
      { ...story, variantKey: "dark-mobile", error },
      { ...story, variantKey: "light-desktop", error: "Another" },
      { ...story, variantKey: "dark-desktop" },
    ]),
  ).toEqual([
    "ui-modal--open: Unable to find a dialog (light-mobile, dark-mobile)",
    "ui-modal--open: Another (light-desktop)",
  ]);
});
