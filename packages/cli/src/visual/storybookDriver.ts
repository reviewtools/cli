import type { CapturableStory, ColorMode } from "@reviewtools/shared";
import type { Page } from "playwright";

/** The first request of a dev server bundles the app. */
export const loadTimeoutMs = 180_000;

/** How the rendering of a story ended: its error is then what it shows. */
export type StoryOutcome =
  | { status: "failed"; message: string }
  | { status: "shown" };

/** What differs from one kind of Storybook to another. */
export interface StorybookDriver {
  /** The page that shows the stories, and nothing else. */
  getUrl: (mode: ColorMode) => string;
  reducedMotion: "no-preference" | "reduce";
  /** Resolves once stories can be listed and shown. */
  waitUntilReady: (page: Page) => Promise<void>;
  listStories: (page: Page) => Promise<CapturableStory[]>;
  /**
   * Takes the story on screen away: what it does as it leaves, a menu that gives
   * the focus back, is then over before the next one.
   */
  hideStory: (page: Page, nextStoryId: string) => Promise<void>;
  showStory: (page: Page, storyId: string) => Promise<void>;
  /**
   * Undefined until it is on screen: asked again and again while the clock of
   * the page moves.
   */
  getStoryOutcome: (
    page: Page,
    storyId: string,
  ) => Promise<StoryOutcome | undefined>;
  close: () => Promise<void>;
}
