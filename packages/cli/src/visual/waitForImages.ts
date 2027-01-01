import type { Page } from "playwright";

/**
 * The images of what is on screen now. The browser never loads a lazy one that
 * is out of sight, or not displayed: waiting for it would never end.
 */
export const waitForImages = (page: Page): Promise<void> =>
  page.evaluate(async () => {
    /** As the browser decides of it: what a parent clips or skips is not seen. */
    const isInSight = (image: HTMLImageElement): Promise<boolean> =>
      new Promise((resolve) => {
        const observer = new IntersectionObserver((entries) => {
          observer.disconnect();
          resolve(entries.some(({ isIntersecting }) => isIntersecting));
        });
        observer.observe(image);
      });

    await Promise.all(
      [...document.images].map(async (image) => {
        const canBeLeftOut = image.loading === "lazy" && !image.complete;
        if (canBeLeftOut && !(await isInSight(image))) return;
        // A broken image is part of the story: it only has to be settled.
        await image.decode().catch(() => {});
      }),
    );
  });
