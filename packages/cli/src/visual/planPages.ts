import type {
  CapturableStory,
  ColorMode,
  Variant,
  ViewportName,
} from "@reviewtools/shared";
import { colorModes, viewportNames } from "@reviewtools/shared";

export interface PlannedStory {
  story: CapturableStory;
  /** The size of the window, unless the story has one of its own. */
  viewport: ViewportName;
}

/** Never without a story. */
export interface PlannedPage {
  mode: ColorMode;
  stories: PlannedStory[];
}

interface PlanPagesParams {
  stories: readonly CapturableStory[];
  /** Those of the project; a story can ask for others. */
  modes: readonly ColorMode[];
  /** Shared between the modes, which have one at least. */
  maxPages: number;
  /** Without the stories that are played and not compared. */
  capturesOnly: boolean;
}

/** A story with a size of its own is captured once per mode. */
const isCapturedIn = (
  { viewport, modes: ownModes }: CapturableStory,
  variant: Variant,
  modes: readonly ColorMode[],
): boolean =>
  (ownModes ?? modes).includes(variant.mode) &&
  (viewport === undefined || variant.viewport === viewportNames[0]);

/** Once is enough for a test, at the size most are written for. */
const isCheckedIn = (
  { modes: ownModes }: CapturableStory,
  variant: Variant,
  modes: readonly ColorMode[],
): boolean =>
  variant.mode === (ownModes ?? modes)[0] && variant.viewport === "desktop";

const isShownIn = (
  story: CapturableStory,
  variant: Variant,
  modes: readonly ColorMode[],
): boolean => {
  if (story.treatment === "skip") return false;
  return story.treatment === "check"
    ? isCheckedIn(story, variant, modes)
    : isCapturedIn(story, variant, modes);
};

/** One each, then the others one by one to whoever has the most to show. */
const sharePages = (
  counts: readonly number[],
  maxPages: number,
): readonly number[] => {
  const pages = counts.map(() => 1);
  const storiesPerPage = (index: number): number =>
    (counts[index] ?? 0) / (pages[index] ?? 1);
  for (let left = maxPages - counts.length; left > 0; left--) {
    const busiest = counts.reduce(
      (best, _count, index) =>
        storiesPerPage(index) > storiesPerPage(best) ? index : best,
      0,
    );
    pages[busiest] = (pages[busiest] ?? 0) + 1;
  }
  return pages;
};

/**
 * Which page shows which stories. The color mode is that of the page; the size
 * is set for each story, so that pages of a mode share everything there is to
 * show in it: the tests, that only run once, do not all wait for the same one.
 */
export const planPages = ({
  stories,
  modes,
  maxPages,
  capturesOnly,
}: PlanPagesParams): PlannedPage[] => {
  const shownStories = capturesOnly
    ? stories.filter(({ treatment }) => treatment !== "check")
    : stories;
  const byMode = colorModes
    .map((mode) => ({
      mode,
      stories: viewportNames.flatMap((viewport) =>
        shownStories
          .filter((story) => isShownIn(story, { mode, viewport }, modes))
          .map((story): PlannedStory => ({ story, viewport })),
      ),
    }))
    .filter((plan) => plan.stories.length > 0);
  const pages = sharePages(
    byMode.map((plan) => plan.stories.length),
    maxPages,
  );

  return byMode.flatMap(({ mode, stories: modeStories }, modeIndex) => {
    const pageCount = pages[modeIndex] ?? 1;
    return Array.from({ length: pageCount }, (_, pageIndex) => ({
      mode,
      stories: modeStories.filter(
        (_story, index) => index % pageCount === pageIndex,
      ),
    })).filter((page) => page.stories.length > 0);
  });
};
