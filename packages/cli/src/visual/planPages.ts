import type {
  CapturableStory,
  ColorMode,
  Variant,
  ViewportName,
} from "@reviewtools/shared";
import { colorModes, viewportNames } from "@reviewtools/shared";

export interface PageVariant extends Variant {
  viewport: ViewportName;
}

/** Never without a story. */
export interface PlannedPage {
  variant: PageVariant;
  stories: CapturableStory[];
}

interface PlanPagesParams {
  stories: readonly CapturableStory[];
  /** Those of the project; a story can ask for others. */
  modes: readonly ColorMode[];
  /** Shared between the variants, which have one at least. */
  maxPages: number;
}

const allVariants: readonly PageVariant[] = colorModes.flatMap((mode) =>
  viewportNames.map((viewport) => ({ mode, viewport })),
);

/** A story with a size of its own is captured once per mode, by one page. */
const isCapturedIn = (
  { viewport, modes: ownModes }: CapturableStory,
  variant: PageVariant,
  modes: readonly ColorMode[],
): boolean =>
  (ownModes ?? modes).includes(variant.mode) &&
  (viewport === undefined || variant.viewport === viewportNames[0]);

/** Once is enough for a test, at the size most are written for. */
const isCheckedIn = (
  { modes: ownModes }: CapturableStory,
  variant: PageVariant,
  modes: readonly ColorMode[],
): boolean =>
  variant.mode === (ownModes ?? modes)[0] && variant.viewport === "desktop";

const isShownIn = (
  story: CapturableStory,
  variant: PageVariant,
  modes: readonly ColorMode[],
): boolean => {
  if (story.treatment === "skip") return false;
  return story.treatment === "check"
    ? isCheckedIn(story, variant, modes)
    : isCapturedIn(story, variant, modes);
};

/** Which page captures which stories: a mode nobody asks for opens none. */
export const planPages = ({
  stories,
  modes,
  maxPages,
}: PlanPagesParams): PlannedPage[] => {
  const byVariant = allVariants
    .map((variant) => ({
      variant,
      stories: stories.filter((story) => isShownIn(story, variant, modes)),
    }))
    .filter((variantPlan) => variantPlan.stories.length > 0);
  const pagesPerVariant = Math.max(1, Math.floor(maxPages / byVariant.length));

  return byVariant.flatMap(({ variant, stories: variantStories }) =>
    Array.from({ length: pagesPerVariant }, (_, pageIndex) => ({
      variant,
      stories: variantStories.filter(
        (_story, index) => index % pagesPerVariant === pageIndex,
      ),
    })).filter((page) => page.stories.length > 0),
  );
};
