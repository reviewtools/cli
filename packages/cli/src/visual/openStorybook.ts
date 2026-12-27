import { setTimeout } from "node:timers/promises";
import type { CapturableStory, ColorMode } from "@reviewtools/shared";
import { getViewportSize } from "@reviewtools/shared";
import type { Browser, Frame, Page } from "playwright";
import { captureUntilStable } from "./captureUntilStable.ts";
import type { StableCapture } from "./captureUntilStable.ts";
import { fitViewport } from "./fitViewport.ts";
import {
  drawFrame,
  installPageClock,
  settle,
  waitForStory,
} from "./pageClock.ts";
import type { PlannedStory } from "./planPages.ts";
import type { StoryOutcome, StorybookDriver } from "./storybookDriver.ts";
import { loadTimeoutMs } from "./storybookDriver.ts";

/** Every run shows the same dates, on any day and on any machine. */
const frozenTime = new Date("2026-01-15T10:00:00Z");

/** Of a frame inside a story. */
const frameTimeoutMs = 15_000;
/**
 * On the page's clock: a slow machine gives a story, and its `play` function,
 * as much time as a fast one.
 */
const storyTimeoutMs = 15_000;
const frameMs = 16;
/**
 * How long a story lives on the page's clock before its capture: what a timer
 * moves (a progress, a delayed text) is always caught at the same point.
 */
const settleMs = 2000;
const settleStepMs = 500;
const stabilityWaitMs = 80;
const framePollMs = 20;
const maxAttempts = 15;

export interface CapturedStory extends StableCapture {
  outcome: StoryOutcome;
}

export interface OpenedStorybook {
  stories: CapturableStory[];
  /** Shows a story and plays it, without an image of it. */
  playStory: (planned: PlannedStory) => Promise<StoryOutcome>;
  captureStory: (planned: PlannedStory) => Promise<CapturedStory>;
  close: () => Promise<void>;
}

interface OpenStorybookParams {
  browser: Browser;
  driver: StorybookDriver;
  mode: ColorMode;
}

/**
 * Another site shown in a frame changes on its own, and loads at its own pace:
 * an empty page takes its place.
 */
const blankForeignFrames = async (page: Page, url: string): Promise<void> => {
  const { origin } = new URL(url);
  await page.route(
    (requestUrl) =>
      /^https?:$/.test(requestUrl.protocol) && requestUrl.origin !== origin,
    async (route) => {
      const request = route.request();
      if (request.resourceType() === "document") {
        await route.fulfill({ contentType: "text/html", body: "" });
      } else {
        await route.fallback();
      }
    },
  );
};

const isFrameLoading = async (frame: Frame): Promise<boolean> => {
  if (frame.url() !== "" && frame.url() !== "about:blank") return false;
  // Until it navigates, a frame is an empty page, which counts as loaded.
  const element = await frame.frameElement();
  const source = await element.getAttribute("src");
  return source !== null && source !== "" && source !== "about:blank";
};

const waitForFrame = async (frame: Frame): Promise<void> => {
  const deadline = Date.now() + frameTimeoutMs;
  while (Date.now() < deadline && (await isFrameLoading(frame))) {
    await setTimeout(framePollMs);
  }
  await frame.waitForLoadState("load", { timeout: frameTimeoutMs });
};

const waitForFrames = async (page: Page): Promise<void> => {
  await Promise.all(
    page
      .frames()
      .filter((frame) => frame !== page.mainFrame())
      // A frame the story removes meanwhile has nothing left to wait for.
      .map((frame) => waitForFrame(frame).catch(() => {})),
  );
};

/** The fonts, images and frames of what is on screen now. */
const waitForContents = async (page: Page): Promise<void> => {
  await page.evaluate(async () => {
    await document.fonts.ready;
    await Promise.all(
      // A broken image is part of the story: it only has to be settled.
      [...document.images].map((image) => image.decode().catch(() => {})),
    );
  });
  await waitForFrames(page);
};

/**
 * Every face declared, before the first story: what is placed next to a text
 * that has yet to get its font stays where it was put.
 */
const loadFonts = (page: Page): Promise<void> =>
  page.evaluate(async () => {
    await Promise.all(
      [...document.fonts].map((font) => font.load().catch(() => {})),
    );
  });

/**
 * What was drawn during an animation stays as it was, a pixel off or with
 * another antialiasing, depending on the frames the browser had time for. A
 * font setting that every element inherits has all of them drawn anew, and no
 * transition follows it.
 */
const redraw = async (page: Page): Promise<void> => {
  for (const smoothing of ["none", ""]) {
    await page.evaluate((value) => {
      document.documentElement.style.setProperty(
        "-webkit-font-smoothing",
        value,
      );
    }, smoothing);
    await drawFrame(page);
  }
};

const settleStory = (page: Page): Promise<void> =>
  settle(page, settleMs, settleStepMs);

/**
 * One page of a color mode, in a context of its own: stories follow each other in
 * the page, which is about forty times faster than loading it for each.
 */
export const openStorybook = async ({
  browser,
  driver,
  mode,
}: OpenStorybookParams): Promise<OpenedStorybook> => {
  const url = driver.getUrl(mode);
  const context = await browser.newContext({
    viewport: getViewportSize({ mode, viewport: "mobile" }),
    colorScheme: mode,
    reducedMotion: driver.reducedMotion,
    locale: "en-US",
    timezoneId: "UTC",
  });
  const page = await context.newPage();
  // A dev server pushes its updates on a socket: they would reload the page or
  // draw their indicator over a story.
  await page.routeWebSocket(/.*/, () => {});
  await blankForeignFrames(page, url);
  await installPageClock(page);
  await page.clock.install({ time: frozenTime });

  await page.goto(url, { timeout: loadTimeoutMs });
  await driver.waitUntilReady(page);
  await loadFonts(page);
  // From here on time only passes when told to.
  await page.clock.pauseAt(new Date(frozenTime.getTime() + loadTimeoutMs));
  const stories = await driver.listStories(page);

  const showStory = async ({
    story: { id: storyId, viewport: ownViewport },
    viewport,
  }: PlannedStory): Promise<StoryOutcome> => {
    // The stories before it moved the clock forward.
    await page.clock.setSystemTime(frozenTime);
    // The one before it may have needed a taller window.
    await page.setViewportSize(
      ownViewport ?? getViewportSize({ mode, viewport }),
    );
    await driver.hideStory(page, storyId);
    await settleStory(page);
    await driver.showStory(page, storyId);
    return waitForStory({
      page,
      storyId,
      timeoutMs: storyTimeoutMs,
      frameMs,
    });
  };

  return {
    stories,

    playStory: showStory,

    captureStory: async (planned) => {
      const outcome = await showStory(planned);
      await settleStory(page);
      await fitViewport({ page, settle: () => settleStory(page) });
      await redraw(page);
      const capture = await captureUntilStable({
        capture: async () => {
          await waitForContents(page);
          return page.screenshot({ animations: "disabled", caret: "hide" });
        },
        wait: () => page.waitForTimeout(stabilityWaitMs),
        maxAttempts,
      });
      return { ...capture, outcome };
    },

    close: () => context.close(),
  };
};
