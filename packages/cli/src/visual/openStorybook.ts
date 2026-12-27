import { setTimeout } from "node:timers/promises";
import type { CapturableStory, Variant } from "@reviewtools/shared";
import { getViewportSize } from "@reviewtools/shared";
import type { Browser, Frame, Page } from "playwright";
import { captureUntilStable } from "./captureUntilStable.ts";
import type { StableCapture } from "./captureUntilStable.ts";
import { fitViewport } from "./fitViewport.ts";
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
/**
 * The clock moves in steps, the browser drawing in between: a layout observer
 * only runs when it draws, and what it renders can wait for a timer.
 */
const settleStepMs = 500;
/** The browser's own `requestAnimationFrame`, which the page's clock replaces. */
const drawFrameKey = "__REVIEWTOOLS_DRAW_FRAME__";
const stabilityWaitMs = 80;
const framePollMs = 20;
const maxAttempts = 15;

export interface CapturedStory extends StableCapture {
  outcome: StoryOutcome;
}

export interface OpenedStorybook {
  stories: CapturableStory[];
  /** Shows a story and plays it, without an image of it. */
  playStory: (story: CapturableStory) => Promise<StoryOutcome>;
  captureStory: (story: CapturableStory) => Promise<CapturedStory>;
  close: () => Promise<void>;
}

interface OpenStorybookParams {
  browser: Browser;
  driver: StorybookDriver;
  variant: Variant;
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

/** Observers run after the callbacks of a frame: the second one follows them. */
const drawFrame = async (page: Page): Promise<void> => {
  await page.evaluate(async (key) => {
    const requestFrame = (
      globalThis as unknown as Record<string, typeof requestAnimationFrame>
    )[key];
    if (!requestFrame) throw new Error("No frame to wait for");
    await new Promise<void>((resolve) => {
      requestFrame(() => {
        requestFrame(() => {
          resolve();
        });
      });
    });
  }, drawFrameKey);
};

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

/**
 * CSS animations follow the browser's time, not the page's clock: they are held
 * and moved with it, so that a `play` function waiting for the end of one sees
 * it at the same point on any machine.
 */
const advanceAnimations = (page: Page, elapsedMs: number): Promise<void> =>
  page.evaluate((elapsed) => {
    for (const animation of document.getAnimations()) {
      if (animation.playState === "running") animation.pause();
      if (animation.playState !== "paused") continue;
      const { playbackRate } = animation;
      const endTime = Number(animation.effect?.getComputedTiming().endTime);
      const time = Number(animation.currentTime ?? 0) + elapsed * playbackRate;
      if (playbackRate > 0 ? time >= endTime : time <= 0) animation.finish();
      else animation.currentTime = time;
    }
  }, elapsedMs);

const settle = async (page: Page): Promise<void> => {
  for (let elapsed = 0; elapsed < settleMs; elapsed += settleStepMs) {
    await advanceAnimations(page, settleStepMs);
    await drawFrame(page);
    await page.clock.runFor(settleStepMs);
  }
};

interface WaitForStoryParams {
  driver: StorybookDriver;
  page: Page;
  storyId: string;
}

/**
 * Storybook renders on timers, which wait for the paused clock. It moves by a
 * millisecond at a time: a `play` function chains timers of no delay, and what
 * the page renders between two of them must not be skipped.
 */
const waitForStory = async ({
  driver,
  page,
  storyId,
}: WaitForStoryParams): Promise<StoryOutcome> => {
  for (let elapsed = 0; elapsed < storyTimeoutMs; elapsed++) {
    const outcome = await driver.getStoryOutcome(page, storyId);
    if (outcome) return outcome;
    if (elapsed % frameMs === 0) {
      await advanceAnimations(page, frameMs);
      await drawFrame(page);
    }
    await page.clock.runFor(1);
  }
  throw new Error(`Story ${storyId} did not render`);
};

/**
 * One page per variant, in a context of its own: stories follow each other in
 * the page, which is about forty times faster than loading it for each.
 */
export const openStorybook = async ({
  browser,
  driver,
  variant,
}: OpenStorybookParams): Promise<OpenedStorybook> => {
  const url = driver.getUrl(variant.mode);
  const viewport = getViewportSize(variant);
  const context = await browser.newContext({
    viewport,
    colorScheme: variant.mode,
    reducedMotion: driver.reducedMotion,
    locale: "en-US",
    timezoneId: "UTC",
  });
  const page = await context.newPage();
  // A dev server pushes its updates on a socket: they would reload the page or
  // draw their indicator over a story.
  await page.routeWebSocket(/.*/, () => {});
  await blankForeignFrames(page, url);
  // Before the clock, which replaces it.
  await page.addInitScript((key) => {
    Object.assign(globalThis, {
      [key]: globalThis.requestAnimationFrame.bind(globalThis),
    });
  }, drawFrameKey);
  await page.clock.install({ time: frozenTime });

  await page.goto(url, { timeout: loadTimeoutMs });
  await driver.waitUntilReady(page);
  await loadFonts(page);
  // From here on time only passes when told to.
  await page.clock.pauseAt(new Date(frozenTime.getTime() + loadTimeoutMs));
  const stories = await driver.listStories(page);

  const showStory = async ({
    id: storyId,
    viewport: ownViewport,
  }: CapturableStory): Promise<StoryOutcome> => {
    // The stories before it moved the clock forward.
    await page.clock.setSystemTime(frozenTime);
    // The one before it may have needed a taller window.
    await page.setViewportSize(ownViewport ?? viewport);
    await driver.hideStory(page, storyId);
    await settle(page);
    await driver.showStory(page, storyId);
    return waitForStory({ driver, page, storyId });
  };

  return {
    stories,

    playStory: showStory,

    captureStory: async (story) => {
      const outcome = await showStory(story);
      await settle(page);
      await fitViewport({ page, settle: () => settle(page) });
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
