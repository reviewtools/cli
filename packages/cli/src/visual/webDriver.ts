import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { describeCapturableStory } from "@reviewtools/shared";
import { CliError } from "../CliError.ts";
import { serveDirectory } from "./serveDirectory.ts";
import type { StoryOutcome, StorybookDriver } from "./storybookDriver.ts";
import { loadTimeoutMs, readOutcomeKey } from "./storybookDriver.ts";

/** Where the page keeps how the rendering of each story ended. */
const outcomesKey = "__REVIEWTOOLS_OUTCOMES__" as const;

interface StorybookChannel {
  on: (event: string, listener: (payload: unknown) => void) => void;
  emit: (event: string, payload: unknown) => void;
}

/** What the preview of a Storybook, from its version 8, puts on the page. */
interface StorybookWindow {
  __STORYBOOK_ADDONS_CHANNEL__: StorybookChannel;
  __STORYBOOK_PREVIEW__?: {
    currentSelection?: { storyId: string };
    /** Absent before the first story. */
    currentRender?: { teardown?: () => Promise<void> };
    extract: () => Promise<
      Record<
        string,
        {
          parameters?: Record<string, unknown>;
          storyGlobals?: Record<string, unknown>;
        }
      >
    >;
    ready: () => Promise<void>;
  };
  __REVIEWTOOLS_OUTCOMES__: Record<string, StoryOutcome | undefined>;
}

interface IndexEntry {
  id: string;
  title: string;
  name: string;
  type: "docs" | "story";
}

const readStories = async (directory: string): Promise<IndexEntry[]> => {
  const path = join(directory, "index.json");
  let index: { entries: Record<string, IndexEntry> };
  try {
    index = JSON.parse(await readFile(path, "utf8")) as typeof index;
  } catch (error) {
    throw new CliError(`${path} is not the index of a built Storybook`, {
      cause: error,
    });
  }
  return Object.values(index.entries).filter(({ type }) => type === "story");
};

interface CreateWebDriverParams {
  /** What `storybook build` wrote. */
  directory: string;
  /**
   * The global that turns its stories dark, as `mode:dark`; undefined when they
   * follow the system.
   */
  darkGlobals: string | undefined;
}

export const createWebDriver = async ({
  directory,
  darkGlobals,
}: CreateWebDriverParams): Promise<StorybookDriver> => {
  const stories = await readStories(directory);
  const [firstStory] = stories;
  if (!firstStory) throw new CliError(`No story in ${directory}`);
  const server = await serveDirectory(directory);

  return {
    getUrl: (mode) => {
      const url = new URL("/iframe.html", server.origin);
      url.searchParams.set("id", firstStory.id);
      url.searchParams.set("viewMode", "story");
      if (mode === "dark" && darkGlobals) {
        url.searchParams.set("globals", darkGlobals);
      }
      return url.href;
    },

    // A `play` function may test an animation, which the preference turns off.
    reducedMotion: "no-preference",

    waitUntilReady: async (page) => {
      await page.waitForFunction(
        () =>
          (globalThis as unknown as StorybookWindow).__STORYBOOK_PREVIEW__
            ?.currentSelection !== undefined,
        undefined,
        { timeout: loadTimeoutMs },
      );
      await page.evaluate(
        async ([key, readKey]) => {
          const storybook = globalThis as unknown as StorybookWindow;
          await storybook.__STORYBOOK_PREVIEW__?.ready();
          const outcomes: Record<string, StoryOutcome | undefined> = {};
          storybook[key] = outcomes;
          Object.assign(globalThis, {
            [readKey]: (storyId: string) => outcomes[storyId],
          });
          const channel = storybook.__STORYBOOK_ADDONS_CHANNEL__;
          // Sent once its `play` function is over.
          channel.on("storyRendered", (storyId) => {
            outcomes[storyId as string] ??= { status: "shown" };
          });
          for (const event of [
            "playFunctionThrewException",
            "storyErrored",
            "storyMissing",
            "storyThrewException",
          ]) {
            channel.on(event, (error) => {
              const storyId =
                storybook.__STORYBOOK_PREVIEW__?.currentSelection?.storyId;
              if (storyId === undefined) return;
              const { message = event } = (error ?? {}) as { message?: string };
              outcomes[storyId] = { status: "failed", message };
            });
          }
        },
        [outcomesKey, readOutcomeKey] as const,
      );
    },

    listStories: async (page) => {
      const settings = await page.evaluate(async () => {
        const preview = (globalThis as unknown as StorybookWindow)
          .__STORYBOOK_PREVIEW__;
        const extracted = (await preview?.extract()) ?? {};
        // The other parameters hold what cannot leave the page.
        return Object.fromEntries(
          Object.entries(extracted).map(([id, story]) => [
            id,
            JSON.stringify({
              parameters: {
                reviewtools: story.parameters?.reviewtools,
                chromatic: story.parameters?.chromatic,
                viewport: story.parameters?.viewport,
              },
              globals: { viewport: story.storyGlobals?.viewport },
            }),
          ]),
        );
      });
      return stories.map(({ id, title, name }) =>
        describeCapturableStory({ id, title, name, settings: settings[id] }),
      );
    },

    // Without waiting for its end, which the paused clock holds back.
    hideStory: (page, nextStoryId) =>
      page.evaluate((id) => {
        const preview = (globalThis as unknown as StorybookWindow)
          .__STORYBOOK_PREVIEW__;
        // Shown again, it is remounted: Storybook cannot do it once it is gone.
        if (preview?.currentSelection?.storyId === id) return;
        preview?.currentRender?.teardown?.().catch(() => {});
      }, nextStoryId),

    showStory: (page, storyId) =>
      page.evaluate(
        ([key, id]) => {
          const storybook = globalThis as unknown as StorybookWindow;
          storybook[key][id] = undefined;
          const isCurrent =
            storybook.__STORYBOOK_PREVIEW__?.currentSelection?.storyId === id;
          // Selecting the story on screen would do nothing.
          storybook.__STORYBOOK_ADDONS_CHANNEL__.emit(
            isCurrent ? "forceRemount" : "setCurrentStory",
            { storyId: id, viewMode: "story" },
          );
        },
        [outcomesKey, storyId] as const,
      ),

    close: () => server.close(),
  };
};
