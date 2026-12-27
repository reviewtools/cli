import type { Page } from "playwright";

/** Past it, a page is most likely one that never ends. */
const maxHeight = 40_000;
/** Of an image: more would not be compared. */
const maxPixels = 40_000_000;
const maxRounds = 3;

/**
 * How much of the story is out of sight, below: of the document, or of what
 * scrolls in its place, as the `ScrollView` of a screen does. A short list that
 * scrolls inside a page is left as it is.
 */
const measureHiddenHeight = (page: Page): Promise<number> =>
  page.evaluate(() => {
    const { innerHeight } = globalThis;
    const root = document.documentElement;
    let hidden = root.scrollHeight - innerHeight;
    for (const element of document.body.querySelectorAll("*")) {
      const height = element.scrollHeight - element.clientHeight;
      if (
        height > hidden &&
        element.clientHeight > innerHeight / 2 &&
        /auto|scroll/.test(getComputedStyle(element).overflowY)
      ) {
        hidden = height;
      }
    }
    return Math.max(hidden, 0);
  });

interface FitViewportParams {
  page: Page;
  /** After each new size, for what depends on it to be laid out again. */
  settle: () => Promise<void>;
}

/** Grows the window until the whole story is in sight. */
export const fitViewport = async ({
  page,
  settle,
}: FitViewportParams): Promise<void> => {
  const initialSize = page.viewportSize();
  if (!initialSize) return;
  const { width } = initialSize;
  const tallest = Math.min(maxHeight, Math.floor(maxPixels / width));
  let { height } = initialSize;
  let hidden = await measureHiddenHeight(page);
  for (let round = 0; round < maxRounds && hidden > 0; round++) {
    const nextHeight = Math.min(height + hidden, tallest);
    if (nextHeight === height) return;
    await page.setViewportSize({ width, height: nextHeight });
    await settle();
    const nextHidden = await measureHiddenHeight(page);
    if (nextHidden >= hidden) {
      // It grows with the window, and would never fit.
      await page.setViewportSize({ width, height });
      await settle();
      return;
    }
    height = nextHeight;
    hidden = nextHidden;
  }
};
