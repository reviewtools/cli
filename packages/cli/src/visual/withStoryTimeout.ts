import { StuckStoryError } from "./StuckStoryError.ts";

interface WithStoryTimeoutParams<Result> {
  storyId: string;
  timeoutMs: number;
  run: () => Promise<Result>;
}

/**
 * In real time: a page that no longer answers does not move its clock either.
 * What `run` waits for is left as it is, and ends with its page.
 */
export const withStoryTimeout = async <Result>({
  storyId,
  timeoutMs,
  run,
}: WithStoryTimeoutParams<Result>): Promise<Result> => {
  const { promise, reject } = Promise.withResolvers<never>();
  const timer = setTimeout(() => {
    reject(
      new StuckStoryError(
        `Story ${storyId} was not over after ${timeoutMs / 1000} s`,
      ),
    );
  }, timeoutMs);
  try {
    return await Promise.race([run(), promise]);
  } finally {
    clearTimeout(timer);
  }
};
