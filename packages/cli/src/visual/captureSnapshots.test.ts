import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { chromium } from "playwright";
import { afterAll, beforeAll, describe, expect, test } from "vitest";
import type { CapturedStorybook } from "./captureSnapshots.ts";
import { captureSnapshots } from "./captureSnapshots.ts";
import { createBrowserHolder } from "./createBrowserHolder.ts";
import type { DirectoryServer } from "./serveDirectory.ts";
import { serveDirectory } from "./serveDirectory.ts";

/** The smallest page that lists and shows stories, given as its source. */
const createStorybookPage = (stories: string): string => `<!doctype html>
<style>
  :root { color-scheme: light dark }
  @keyframes turn { to { transform: rotate(360deg) } }
  .spinner { width: 40px; height: 40px; background: teal; animation: turn 1s infinite linear }
</style>
<main></main>
<script>
  const stories = {${stories}};
  globalThis.__REVIEWTOOLS_STORYBOOK__ = {
    isReady: () => true,
    listStories: () => Object.entries(stories).map(([id, { reviewtools }]) => (
      { id, title: "Example", name: id, parameters: { reviewtools } }
    )),
    showStory: (id) => {
      const story = document.createElement("div");
      story.dataset.testid = id;
      story.innerHTML = stories[id].html;
      document.querySelector("main").replaceChildren(story);
      stories[id].run?.();
    },
  };
</script>`;

/** One of them animated. */
const storybookPage = createStorybookPage(`
    text: { html: "<p>Text</p>" },
    spinner: { html: '<div class="spinner"></div>' },
    clock: { html: "<p id=clock></p>", run: () => {
      setInterval(() => {
        const clock = document.getElementById("clock");
        if (clock) clock.textContent = new Date().toISOString();
      }, 100);
    } },
    themed: { html: "<p>Themed</p>", reviewtools: { modes: ["light", "dark"] } },
    test: { html: "<p>Test</p>", reviewtools: { snapshot: false } },
    left: { html: "<p>Left out</p>", reviewtools: { exclude: true } },
`);

/**
 * Two never end: one holds its page, the other has lazy images that are out of
 * sight even in the tallest window, which the browser never loads.
 */
const stuckStorybookPage = createStorybookPage(`
    before: { html: "<p>Before</p>" },
    endless: { html: "<p>Endless</p>", run: () => { for (;;); } },
    gallery: { html: Array.from({ length: 40 }, (_, index) =>
      '<img loading="lazy" style="display:block;width:100px;height:2000px" src="data:image/svg+xml,' +
      encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1 20"><rect width="1" height="20" fill="hsl(' + index * 9 + ' 50% 50%)"/></svg>') +
      '">').join("") },
    after: { html: "<p>After</p>" },
`);

const hasBrowser = await chromium.launch().then(
  async (browser) => {
    await browser.close();
    return true;
  },
  () => false,
);

describe.skipIf(!hasBrowser)("captureSnapshots", () => {
  const browsers = createBrowserHolder();
  let directory: string;
  let server: DirectoryServer;

  beforeAll(async () => {
    directory = await mkdtemp(join(tmpdir(), "reviewtools-capture-"));
    await writeFile(join(directory, "index.html"), storybookPage);
    await writeFile(join(directory, "stuck.html"), stuckStorybookPage);
    server = await serveDirectory(directory);
  });

  afterAll(async () => {
    await browsers.close();
    await server.close();
    await rm(directory, { recursive: true });
  });

  const capture = (): Promise<CapturedStorybook> =>
    captureSnapshots({
      browsers,
      source: { kind: "react-native", url: `${server.origin}/index.html` },
      modes: ["light"],
      capturesOnly: false,
    });

  test("captures each story in its variants, the same every time", async () => {
    const base = await capture();
    expect(
      base.snapshots
        .map(({ storyId, variantKey }) => `${storyId} ${variantKey}`)
        .toSorted(),
    ).toEqual([
      "clock light-desktop",
      "clock light-mobile",
      "spinner light-desktop",
      "spinner light-mobile",
      "text light-desktop",
      "text light-mobile",
      "themed dark-desktop",
      "themed dark-mobile",
      "themed light-desktop",
      "themed light-mobile",
    ]);
    expect(base.failures).toEqual([]);

    const head = await capture();
    expect(head.snapshots.map(({ hash }) => hash)).toEqual(
      base.snapshots.map(({ hash }) => hash),
    );
  }, 120_000);

  test("a story that never ends fails, and the others are captured", async () => {
    const { snapshots, failures } = await captureSnapshots({
      browsers,
      source: { kind: "react-native", url: `${server.origin}/stuck.html` },
      modes: ["light"],
      capturesOnly: false,
      storyTimeoutMs: 5000,
    });
    expect(new Set(snapshots.map(({ storyId }) => storyId))).toEqual(
      new Set(["before", "after"]),
    );
    expect(snapshots).toHaveLength(4);
    expect(
      failures
        .map(({ error, variantKey }) => `${error} (${variantKey})`)
        .toSorted(),
    ).toEqual([
      "Story endless was not over after 5 s (light-desktop)",
      "Story endless was not over after 5 s (light-mobile)",
      "Story gallery was not over after 5 s (light-desktop)",
      "Story gallery was not over after 5 s (light-mobile)",
    ]);
  }, 60_000);
});
