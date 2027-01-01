import type { Page } from "playwright";
import { StuckStoryError } from "./StuckStoryError.ts";
import type { StoryOutcome } from "./storybookDriver.ts";
import { readOutcomeKey } from "./storybookDriver.ts";

/** What moves the clock from inside the page, see `installPageClock`. */
const toolsKey = "__REVIEWTOOLS_CLOCK__";

/** What `page.clock` puts in each frame, and calls from outside. */
interface ClockWindow {
  __pwClock?: { controller: { runFor: (elapsedMs: number) => Promise<void> } };
}

interface WaitForOutcomeParams {
  storyId: string;
  /** Of the page's clock, already gone since the story was asked for. */
  elapsedMs: number;
  timeoutMs: number;
  frameMs: number;
}

interface PageClockTools {
  drawFrame: () => Promise<void>;
  settle: (durationMs: number, stepMs: number) => Promise<void>;
  waitForOutcome: (
    params: WaitForOutcomeParams,
  ) => Promise<{ elapsedMs: number; outcome: StoryOutcome | undefined }>;
}

/**
 * The clock moves by a millisecond thousands of times: asked from outside, one
 * by one, most of a capture would be spent on the way. Runs in the page, before
 * its clock is replaced.
 */
const createTools = ([key, outcomeKey]: readonly [string, string]): void => {
  const requestFrame = globalThis.requestAnimationFrame.bind(globalThis);
  const now = performance.now.bind(performance);
  /** So that whoever drives the page is not left without an answer. */
  const maxRealMs = 1000;

  const channel = new MessageChannel();
  const waiting: (() => void)[] = [];
  channel.port1.addEventListener("message", () => {
    waiting.shift()?.();
  });
  channel.port1.start();
  const yieldOnce = (): Promise<void> =>
    new Promise((resolve) => {
      waiting.push(resolve);
      channel.port2.postMessage(undefined);
    });

  /**
   * Lets what the page has queued run before time moves on. React works in two
   * turns, what it renders and then its effects: more than that is a margin.
   */
  const yieldToPage = async (): Promise<void> => {
    for (let turn = 0; turn < 5; turn++) await yieldOnce();
  };

  /** Observers run after the callbacks of a frame, and before its next turn. */
  const drawFrame = (): Promise<void> =>
    new Promise((resolve) => {
      requestFrame(() => {
        yieldToPage().then(resolve, resolve);
      });
    });

  /** Those of the frames a story shows too: foreign ones are blank. */
  const listWindows = (root: Window): Window[] => [
    root,
    ...Array.from({ length: root.length }, (_, index) => root[index]!).flatMap(
      (child) => {
        try {
          return child.document ? listWindows(child) : [];
        } catch {
          return [];
        }
      },
    ),
  ];

  /** A frame can go to another site after it was listed, out of reach then. */
  const findClock = (each: Window): ClockWindow["__pwClock"] => {
    try {
      return (each as unknown as ClockWindow).__pwClock;
    } catch {
      return undefined;
    }
  };

  const runFor = async (elapsedMs: number): Promise<void> => {
    for (const each of listWindows(globalThis.window)) {
      const clock = findClock(each);
      if (clock) await clock.controller.runFor(elapsedMs);
      else if (each === globalThis.window) throw new Error("No clock to move");
    }
    await yieldToPage();
  };

  /**
   * CSS animations follow the browser's time, not the page's clock: they are held
   * and moved with it, so that a `play` function waiting for the end of one sees
   * it at the same point on any machine.
   */
  const advanceAnimations = (elapsedMs: number): void => {
    for (const animation of document.getAnimations()) {
      if (animation.playState === "running") animation.pause();
      if (animation.playState !== "paused") continue;
      const { playbackRate } = animation;
      const endTime = Number(animation.effect?.getComputedTiming().endTime);
      const time =
        Number(animation.currentTime ?? 0) + elapsedMs * playbackRate;
      if (playbackRate > 0 ? time >= endTime : time <= 0) animation.finish();
      else animation.currentTime = time;
    }
  };

  const tools: PageClockTools = {
    drawFrame,

    settle: async (durationMs, stepMs) => {
      for (let elapsed = 0; elapsed < durationMs; elapsed += stepMs) {
        advanceAnimations(stepMs);
        await drawFrame();
        await runFor(stepMs);
      }
    },

    waitForOutcome: async ({ storyId, elapsedMs, timeoutMs, frameMs }) => {
      const readOutcome = (
        globalThis as unknown as Record<
          string,
          (id: string) => StoryOutcome | undefined
        >
      )[outcomeKey];
      const startedAt = now();
      let elapsed = elapsedMs;
      while (elapsed < timeoutMs && now() - startedAt < maxRealMs) {
        const outcome = readOutcome?.(storyId);
        if (outcome) return { elapsedMs: elapsed, outcome };
        if (elapsed % frameMs === 0) {
          advanceAnimations(frameMs);
          await drawFrame();
        }
        await runFor(1);
        elapsed += 1;
      }
      return { elapsedMs: elapsed, outcome: undefined };
    },
  };
  Object.assign(globalThis, { [key]: tools });
};

/** Before the clock of the page, which replaces what this keeps. */
export const installPageClock = (page: Page): Promise<unknown> =>
  page.addInitScript(createTools, [toolsKey, readOutcomeKey] as const);

type ToolsWindow = Record<string, PageClockTools>;

export const drawFrame = (page: Page): Promise<void> =>
  page.evaluate(
    (key) => (globalThis as unknown as ToolsWindow)[key]!.drawFrame(),
    toolsKey,
  );

/**
 * The clock moves in steps, the browser drawing in between: a layout observer
 * only runs when it draws, and what it renders can wait for a timer.
 */
export const settle = (
  page: Page,
  durationMs: number,
  stepMs: number,
): Promise<void> =>
  page.evaluate(
    ([key, duration, step]) =>
      (globalThis as unknown as ToolsWindow)[key]!.settle(duration, step),
    [toolsKey, durationMs, stepMs] as const,
  );

interface WaitForStoryParams {
  page: Page;
  storyId: string;
  /** On the page's clock. */
  timeoutMs: number;
  frameMs: number;
}

/**
 * Storybook renders on timers, which wait for the paused clock. It moves by a
 * millisecond at a time: a `play` function chains timers of no delay, and what
 * the page renders between two of them must not be skipped.
 */
export const waitForStory = async ({
  page,
  storyId,
  timeoutMs,
  frameMs,
}: WaitForStoryParams): Promise<StoryOutcome> => {
  let elapsedMs = 0;
  while (elapsedMs < timeoutMs) {
    const answer = await page.evaluate(
      ([key, params]) =>
        (globalThis as unknown as ToolsWindow)[key]!.waitForOutcome(params),
      [toolsKey, { storyId, elapsedMs, timeoutMs, frameMs }] as const,
    );
    if (answer.outcome) return answer.outcome;
    ({ elapsedMs } = answer);
  }
  throw new StuckStoryError(`Story ${storyId} did not render`);
};
