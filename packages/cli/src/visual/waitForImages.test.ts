import { chromium } from "playwright";
import { afterAll, describe, expect, test } from "vitest";
import { waitForImages } from "./waitForImages.ts";

const browser = await chromium.launch().catch(() => undefined);

const imageUrl = "http://images.example/image.svg";
const image = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1 1"/>`;
const lazyImage = `<img loading="lazy" src="${imageUrl}" style="width:50px;height:50px">`;

describe.skipIf(!browser)("waitForImages", () => {
  afterAll(() => browser?.close());

  /** How many images are loaded once it has waited, each coming late. */
  const countLoaded = async (body: string): Promise<number> => {
    if (!browser) throw new Error("No browser");
    const page = await browser.newPage();
    await page.route(imageUrl, async (route) => {
      await new Promise((resolve) => {
        setTimeout(resolve, 200);
      });
      await route.fulfill({ contentType: "image/svg+xml", body: image });
    });
    await page.setContent(body, { waitUntil: "commit" });
    await waitForImages(page);
    const loaded = await page.evaluate(
      () =>
        [...document.images].filter(({ naturalWidth }) => naturalWidth > 0)
          .length,
    );
    await page.close();
    return loaded;
  };

  test("waits for a lazy image in sight", async () => {
    expect(await countLoaded(lazyImage)).toBe(1);
  });

  test("not for the one far below", async () => {
    expect(
      await countLoaded(`<div style="height:20000px"></div>${lazyImage}`),
    ).toBe(0);
  });

  test("nor for the one that is not displayed", async () => {
    expect(
      await countLoaded(`<div style="display:none">${lazyImage}</div>`),
    ).toBe(0);
  });

  test("a broken image is settled", async () => {
    expect(await countLoaded('<img src="data:image/png;base64,broken">')).toBe(
      0,
    );
  });
});
