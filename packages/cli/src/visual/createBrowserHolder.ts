import type { Browser } from "playwright";
import { chromium } from "playwright";
import { CliError } from "../CliError.ts";

export interface BrowserHolder {
  /** The one running, or a new one after a crash. */
  getBrowser: () => Promise<Browser>;
  close: () => Promise<void>;
}

const browserArguments = [
  // Drawing only what moved leaves traces of what was there before.
  "--disable-partial-raster",
  // A page waits for many frames, and its clock does not follow them: they come
  // as fast as they are drawn, not sixty times a second.
  "--disable-frame-rate-limit",
  "--disable-gpu-vsync",
];

const launchBrowser = async (): Promise<Browser> => {
  try {
    return await chromium.launch({ args: browserArguments });
  } catch (error) {
    if ((error as Error).message.includes("Executable doesn't exist")) {
      throw new CliError(
        "No browser to capture with. Install it with: reviewtools install-browser",
        { cause: error },
      );
    }
    throw error;
  }
};

export const createBrowserHolder = (
  launch: () => Promise<Browser> = launchBrowser,
): BrowserHolder => {
  let browser: Promise<Browser> | undefined;

  return {
    getBrowser: async () => {
      const current = browser;
      const running = await current;
      if (running?.isConnected()) return running;
      // Whoever comes first replaces it, for all the pages it took down.
      if (browser === current) browser = launch();
      if (!browser) throw new Error("No browser");
      return browser;
    },
    close: async () => {
      const last = await browser;
      browser = undefined;
      await last?.close();
    },
  };
};
