import { createHash } from "node:crypto";
import { availableParallelism } from "node:os";
import { stripVTControlCharacters } from "node:util";
import type {
  CapturableStory,
  ColorMode,
  StoryFailure,
  VisualSnapshot,
} from "@reviewtools/shared";
import { getVariantKey, reportLimits } from "@reviewtools/shared";
import { CliError } from "../CliError.ts";
import type { BrowserHolder } from "./createBrowserHolder.ts";
import type { OpenedStorybook } from "./openStorybook.ts";
import { openStorybook } from "./openStorybook.ts";
import type { PlannedPage } from "./planPages.ts";
import { planPages } from "./planPages.ts";
import { createReactNativeDriver } from "./reactNativeDriver.ts";
import type { StoryOutcome, StorybookDriver } from "./storybookDriver.ts";
import { createWebDriver } from "./webDriver.ts";

export interface CapturedSnapshot extends VisualSnapshot {
  image: Buffer;
}

export interface CapturedStorybook {
  snapshots: CapturedSnapshot[];
  /** Of the stories that are played and not compared. */
  failures: StoryFailure[];
}

export type StorybookSource =
  | { kind: "react-native"; url: string }
  | { kind: "web"; directory: string; darkGlobals: string | undefined };

interface CaptureSnapshotsParams {
  browsers: BrowserHolder;
  source: StorybookSource;
  /** Those of the project; a story can ask for others. */
  modes: readonly ColorMode[];
}

/**
 * Pages side by side, each showing stories one after the other. A page mostly
 * waits for the next frame, so a machine with cores to spare has more of them;
 * never many: each can hold 500 MB.
 */
const maxPages = availableParallelism() >= 8 ? 8 : 4;

interface CapturePageParams extends Pick<CaptureSnapshotsParams, "browsers"> {
  driver: StorybookDriver;
  page: PlannedPage;
}

const describeError = (outcome: StoryOutcome): string | undefined => {
  if (outcome.status === "shown") return undefined;
  const [firstLine = ""] = stripVTControlCharacters(outcome.message)
    .trim()
    .split("\n");
  const error = firstLine.slice(0, reportLimits.storyErrorLength);
  return error === "" ? "Unknown error" : error;
};

const capturePage = async ({
  browsers,
  driver,
  page: { variant, stories },
}: CapturePageParams): Promise<CapturedStorybook> => {
  const open = async (): Promise<OpenedStorybook> =>
    openStorybook({ browser: await browsers.getBrowser(), driver, variant });
  let storybook = await open();

  /** The page of a story can crash: the ones before it are not lost for it. */
  const withNewPageOnFailure = async <Result>(
    story: CapturableStory,
    run: (opened: OpenedStorybook) => Promise<Result>,
  ): Promise<Result> => {
    try {
      return await run(storybook);
    } catch (error) {
      const [reason = ""] = (error as Error).message.split("\n");
      console.warn(
        `${story.id} (${getVariantKey(variant)}) shown again in a new page: ${reason}`,
      );
      // Nothing is left to close after a crash.
      await storybook.close().catch(() => {});
      storybook = await open();
      return run(storybook);
    }
  };

  try {
    const snapshots: CapturedSnapshot[] = [];
    const failures: StoryFailure[] = [];
    for (const story of stories) {
      const described = {
        storyId: story.id,
        title: story.title,
        name: story.name,
        variantKey: getVariantKey({
          mode: variant.mode,
          viewport: story.viewport ?? variant.viewport,
        }),
      };
      if (story.treatment === "check") {
        const error = describeError(
          await withNewPageOnFailure(story, (opened) =>
            opened.playStory(story),
          ),
        );
        if (error !== undefined) failures.push({ ...described, error });
        continue;
      }
      const { image, isUnstable, outcome } = await withNewPageOnFailure(
        story,
        (opened) => opened.captureStory(story),
      );
      const error = describeError(outcome);
      snapshots.push({
        ...described,
        hash: createHash("sha256").update(image).digest("hex"),
        isUnstable,
        ...(error === undefined ? {} : { error }),
        image,
      });
    }
    return { snapshots, failures };
  } finally {
    await storybook.close().catch(() => {});
  }
};

const createDriver = (source: StorybookSource): Promise<StorybookDriver> =>
  source.kind === "web"
    ? createWebDriver(source)
    : Promise.resolve(createReactNativeDriver(source.url));

type ListStoriesParams = Omit<CapturePageParams, "page"> & {
  mode: ColorMode;
};

const listStories = async ({
  browsers,
  driver,
  mode,
}: ListStoriesParams): Promise<CapturableStory[]> => {
  const storybook = await openStorybook({
    browser: await browsers.getBrowser(),
    driver,
    variant: { mode, viewport: "mobile" },
  });
  await storybook.close();
  return storybook.stories;
};

/** Every story in every variant it is captured in. */
export const captureSnapshots = async ({
  browsers,
  source,
  modes,
}: CaptureSnapshotsParams): Promise<CapturedStorybook> => {
  const driver = await createDriver(source);
  try {
    const stories = await listStories({
      browsers,
      driver,
      mode: modes[0] ?? "light",
    });
    const pages = planPages({
      stories,
      modes,
      maxPages,
    });
    if (pages.length === 0) throw new CliError("No story to capture");
    const byPage = await Promise.all(
      pages.map((page) => capturePage({ browsers, driver, page })),
    );
    return {
      snapshots: byPage.flatMap(({ snapshots }) => snapshots),
      failures: byPage.flatMap(({ failures }) => failures),
    };
  } finally {
    await driver.close();
  }
};
