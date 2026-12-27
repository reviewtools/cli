import type { StorybookCaptureBridge } from "@reviewtools/shared";
import {
  describeCapturableStory,
  storybookCaptureBridgeKey,
  storybookCaptureParam,
} from "@reviewtools/shared";
import type { StorybookDriver } from "./storybookDriver.ts";
import { loadTimeoutMs, readOutcomeKey } from "./storybookDriver.ts";

type BridgeGlobal = Record<string, StorybookCaptureBridge | undefined>;

/** A React Native Storybook shown on the web, through the bridge it installs. */
export const createReactNativeDriver = (url: string): StorybookDriver => ({
  // Its stories follow the color mode of the system.
  getUrl: () => {
    const captureUrl = new URL(url);
    captureUrl.searchParams.set(storybookCaptureParam, "1");
    return captureUrl.href;
  },

  reducedMotion: "reduce",

  waitUntilReady: async (page) => {
    await page.waitForFunction(
      (key) => (globalThis as unknown as BridgeGlobal)[key]?.isReady() ?? false,
      storybookCaptureBridgeKey,
      { timeout: loadTimeoutMs },
    );
    await page.evaluate((key) => {
      Object.assign(globalThis, {
        [key]: (storyId: string) =>
          document.querySelector(`[data-testid="${CSS.escape(storyId)}"]`)
            ? { status: "shown" }
            : undefined,
      });
    }, readOutcomeKey);
  },

  listStories: async (page) => {
    const stories = await page.evaluate(
      (key) =>
        ((globalThis as unknown as BridgeGlobal)[key]?.listStories() ?? []).map(
          ({ id, title, name, parameters, globals }) => ({
            id,
            title,
            name,
            settings: JSON.stringify({
              parameters: {
                reviewtools: parameters?.reviewtools,
                chromatic: parameters?.chromatic,
                viewport: parameters?.viewport,
              },
              globals: { viewport: globals?.viewport },
            }),
          }),
        ),
      storybookCaptureBridgeKey,
    );
    return stories.map(describeCapturableStory);
  },

  // Its stories have no `play` function: they leave nothing open.
  hideStory: () => Promise.resolve(),

  showStory: (page, storyId) =>
    page.evaluate(
      ([key, id]) => {
        (globalThis as unknown as BridgeGlobal)[key]?.showStory(id);
      },
      [storybookCaptureBridgeKey, storyId] as const,
    ),

  close: () => Promise.resolve(),
});
