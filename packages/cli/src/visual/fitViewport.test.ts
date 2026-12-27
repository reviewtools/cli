import { afterAll, describe, expect, test } from "vitest";
import type { Browser } from "playwright";
import { chromium } from "playwright";
import { fitViewport } from "./fitViewport.ts";

const initialSize = { width: 390, height: 844 };

/** Undefined on a machine that has none installed: it only runs unit tests. */
const launchBrowser = async (): Promise<Browser | undefined> => {
  try {
    return await chromium.launch();
  } catch (error) {
    if ((error as Error).message.includes("Executable doesn't exist")) {
      return undefined;
    }
    throw error;
  }
};

const browser = await launchBrowser();

describe.skipIf(!browser)("fitViewport", () => {
  afterAll(() => browser?.close());

  const fit = async (body: string): Promise<number | undefined> => {
    if (!browser) throw new Error("No browser");
    const page = await browser.newPage({ viewport: initialSize });
    await page.setContent(`<body style="margin:0">${body}</body>`);
    await fitViewport({ page, settle: () => Promise.resolve() });
    const height = page.viewportSize()?.height;
    await page.close();
    return height;
  };

  test("a long document is shown whole", async () => {
    expect(await fit('<div style="height:12000px"></div>')).toBe(12_000);
  });

  test("so is what scrolls inside a screen, below its header", async () => {
    expect(
      await fit(`<div style="display:flex;flex-direction:column;height:100vh">
        <div style="flex:none;height:60px"></div>
        <div style="flex:1;min-height:0;overflow-y:auto">
          <div style="height:3000px"></div>
        </div>
      </div>`),
    ).toBe(3060);
  });

  test("a short list inside a page keeps scrolling", async () => {
    expect(
      await fit(`<div style="height:200px;overflow-y:auto">
        <div style="height:3000px"></div>
      </div>`),
    ).toBe(initialSize.height);
  });

  test("a page taller than any window is left at its size", async () => {
    expect(await fit('<div style="height:calc(100vh + 80px)"></div>')).toBe(
      initialSize.height,
    );
  });

  test("a page that never ends stops somewhere", async () => {
    expect(await fit('<div style="height:900000px"></div>')).toBe(40_000);
  });
});
