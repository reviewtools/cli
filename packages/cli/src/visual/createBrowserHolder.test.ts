import { expect, test, vi } from "vitest";
import type { Browser } from "playwright";
import { createBrowserHolder } from "./createBrowserHolder.ts";

const createFakeBrowser = () => {
  let isConnected = true;
  return {
    isConnected: () => isConnected,
    close: () => {
      isConnected = false;
      return Promise.resolve();
    },
  };
};

test("a browser that crashed is replaced once, for every page it had", async () => {
  const launch = vi.fn<() => Promise<Browser>>(() =>
    Promise.resolve(createFakeBrowser() as unknown as Browser),
  );
  const holder = createBrowserHolder(launch);
  const [first, same] = await Promise.all([
    holder.getBrowser(),
    holder.getBrowser(),
  ]);
  expect(same).toBe(first);

  await first.close();
  const [second, alsoSecond] = await Promise.all([
    holder.getBrowser(),
    holder.getBrowser(),
  ]);
  expect(second).not.toBe(first);
  expect(alsoSecond).toBe(second);
  expect(launch).toHaveBeenCalledTimes(2);

  await holder.close();
  expect(second.isConnected()).toBe(false);
});
