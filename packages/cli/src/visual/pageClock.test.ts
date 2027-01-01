import type { Browser, Page } from "playwright";
import { chromium } from "playwright";
import { afterAll, beforeEach, describe, expect, test } from "vitest";
import { installPageClock, waitForStory } from "./pageClock.ts";
import { readOutcomeKey } from "./storybookDriver.ts";

const browser = await chromium.launch().catch(() => undefined);

/** Shows its story when `done` is called. */
const createHtml = (script: string): string => `<!doctype html>
<p></p>
<script>
  const outcomes = {};
  globalThis.${readOutcomeKey} = (id) => outcomes[id];
  const done = (message) => {
    outcomes.story = message ? { status: "failed", message } : { status: "shown" };
  };
  globalThis.start = () => { ${script} };
</script>`;

describe.skipIf(!browser)("the clock of a page", () => {
  let page: Page;

  afterAll(async () => {
    await browser?.close();
  });

  beforeEach(async () => {
    page = await (browser as Browser).newPage();
    await installPageClock(page);
    await page.clock.install({ time: 0 });
  });

  const show = async (script: string, timeoutMs = 2000) => {
    await page.route("**/*", (route) =>
      route.fulfill({ contentType: "text/html", body: createHtml(script) }),
    );
    await page.goto("http://story.example/");
    await page.clock.pauseAt(1_000_000);
    await page.evaluate(() => {
      (globalThis as unknown as { start: () => void }).start();
    });
    return waitForStory({ page, storyId: "story", timeoutMs, frameMs: 16 });
  };

  test("moves the timers of the page, and nothing else does", async () => {
    expect(await show("setTimeout(done, 500)")).toEqual({ status: "shown" });
    const now = await page.evaluate(() => Date.now());
    expect(now).toBeGreaterThanOrEqual(1_000_500);
    expect(now).toBeLessThan(1_000_600);
  });

  test("what the page does in several turns is over before the next millisecond", async () => {
    // As React, which renders in a turn and runs its effects in another.
    const outcome = await show(`
      const { port1, port2 } = new MessageChannel();
      let turns = 0;
      port1.onmessage = () => {
        turns += 1;
        if (turns % 3 !== 0) port2.postMessage(undefined);
      };
      let expected = 0;
      const step = () => {
        if (turns !== expected) return done(turns + " turns, not " + expected);
        if (expected === 60) return done();
        expected += 3;
        port2.postMessage(undefined);
        setTimeout(step, 1);
      };
      setTimeout(step, 1);
    `);
    expect(outcome).toEqual({ status: "shown" });
  });

  test("a frame that goes to another site meanwhile is left alone", async () => {
    // Listed while it is still empty, and foreign once its turn comes.
    const outcome = await show(`
      const frame = document.body.appendChild(document.createElement("iframe"));
      const { controller } = globalThis.__pwClock;
      const runFor = controller.runFor.bind(controller);
      controller.runFor = async (elapsed) => {
        controller.runFor = runFor;
        await runFor(elapsed);
        await new Promise((resolve) => {
          frame.addEventListener("load", resolve, { once: true });
          frame.src = "http://other.example/";
        });
      };
      setTimeout(done, 100);
    `);
    expect(outcome).toEqual({ status: "shown" });
  });

  test("a story that never comes is an error, on the page's clock", async () => {
    await expect(show("", 300)).rejects.toThrow("Story story did not render");
  });
});
