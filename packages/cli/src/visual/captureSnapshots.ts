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
import type { PlannedPage, PlannedStory } from "./planPages.ts";
import { planPages } from "./planPages.ts";
import { createReactNativeDriver } from "./reactNativeDriver.ts";
import type { StoryOutcome, StorybookDriver } from "./storybookDriver.ts";
import { StuckStoryError } from "./StuckStoryError.ts";
import { createWebDriver } from "./webDriver.ts";
import { withStoryTimeout } from "./withStoryTimeout.ts";

export interface CapturedSnapshot extends VisualSnapshot {
  image: Buffer;
}

export interface CapturedStorybook {
  snapshots: CapturedSnapshot[];
  /** Of the stories without an image: played and not compared, or stuck. */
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
  /** Without the stories that are played and not compared. */
  capturesOnly: boolean;
  storyTimeoutMs?: number;
}

/**
 * Pages side by side, each showing stories one after the other. A page mostly
 * waits for the next frame, so a machine with cores to spare has more of them;
 * never many: each can hold 500 MB.
 */
const maxPages = availableParallelism() >= 8 ? 8 : 4;

/** Far more than the slowest story needs, on the slowest machine. */
const defaultStoryTimeoutMs = 2 * 60_000;

interface CapturePageParams extends Pick<CaptureSnapshotsParams, "browsers"> {
  driver: StorybookDriver;
  storyTimeoutMs: number;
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
  storyTimeoutMs,
  page: { mode, stories },
}: CapturePageParams): Promise<CapturedStorybook> => {
  const open = async (): Promise<OpenedStorybook> =>
    openStorybook({ browser: await browsers.getBrowser(), driver, mode });
  let storybook = await open();
  const reopen = async (): Promise<void> => {
    // Nothing is left to close after a crash.
    await storybook.close().catch(() => {});
    storybook = await open();
  };

  /** The page of a story can crash: the ones before it are not lost for it. */
  const withNewPageOnFailure = async <Result>(
    { story, viewport }: PlannedStory,
    run: (opened: OpenedStorybook) => Promise<Result>,
  ): Promise<Result> => {
    const runInTime = (): Promise<Result> =>
      withStoryTimeout({
        storyId: story.id,
        timeoutMs: storyTimeoutMs,
        run: () => run(storybook),
      });
    try {
      return await runInTime();
    } catch (error) {
      const [reason = ""] = (error as Error).message.split("\n");
      console.warn(
        `${story.id} (${getVariantKey({ mode, viewport })}) shown again in a new page: ${reason}`,
      );
      await reopen();
      return runInTime();
    }
  };

  /**
   * The first story of its kind in a page can fail where the next ones pass, for
   * what it finds not loaded yet: one that fails twice is broken.
   */
  const withNewTryOnFailure = async <Result>(
    planned: PlannedStory,
    run: (opened: OpenedStorybook) => Promise<Result>,
    getOutcome: (result: Result) => StoryOutcome,
  ): Promise<Result> => {
    const result = await withNewPageOnFailure(planned, run);
    return getOutcome(result).status === "shown"
      ? result
      : withNewPageOnFailure(planned, run);
  };

  try {
    const snapshots: CapturedSnapshot[] = [];
    const failures: StoryFailure[] = [];
    for (const planned of stories) {
      const { story, viewport } = planned;
      const described = {
        storyId: story.id,
        title: story.title,
        name: story.name,
        variantKey: getVariantKey({
          mode,
          viewport: story.viewport ?? viewport,
        }),
      };
      try {
        if (story.treatment === "check") {
          const error = describeError(
            await withNewTryOnFailure(
              planned,
              (opened) => opened.playStory(planned),
              (outcome) => outcome,
            ),
          );
          if (error !== undefined) failures.push({ ...described, error });
          continue;
        }
        const { image, isUnstable, outcome } = await withNewTryOnFailure(
          planned,
          (opened) => opened.captureStory(planned),
          (captured) => captured.outcome,
        );
        const error = describeError(outcome);
        snapshots.push({
          ...described,
          hash: createHash("sha256").update(image).digest("hex"),
          isUnstable,
          ...(error === undefined ? {} : { error }),
          image,
        });
      } catch (error) {
        if (!(error instanceof StuckStoryError)) throw error;
        failures.push({ ...described, error: error.message });
        await reopen();
      }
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

type ListStoriesParams = Omit<CapturePageParams, "page" | "storyTimeoutMs"> & {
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
    mode,
  });
  await storybook.close();
  return storybook.stories;
};

/** Every story in every variant it is captured in. */
export const captureSnapshots = async ({
  browsers,
  source,
  modes,
  capturesOnly,
  storyTimeoutMs = defaultStoryTimeoutMs,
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
      capturesOnly,
    });
    if (pages.length === 0) throw new CliError("No story to capture");
    const byPage = await Promise.all(
      pages.map((page) =>
        capturePage({ browsers, driver, storyTimeoutMs, page }),
      ),
    );
    return {
      snapshots: byPage.flatMap(({ snapshots }) => snapshots),
      failures: byPage.flatMap(({ failures }) => failures),
    };
  } finally {
    await driver.close();
  }
};
