export interface StableCapture {
  image: Buffer;
  isUnstable: boolean;
}

interface CaptureUntilStableParams {
  capture: () => Promise<Buffer>;
  /** Between two captures, for what is still moving to move. */
  wait: () => Promise<void>;
  maxAttempts: number;
}

/** Captures until the same image comes twice in a row. */
export const captureUntilStable = async ({
  capture,
  wait,
  maxAttempts,
}: CaptureUntilStableParams): Promise<StableCapture> => {
  let previous = await capture();
  for (let attempt = 1; attempt < maxAttempts; attempt++) {
    await wait();
    const image = await capture();
    if (image.equals(previous)) return { image, isUnstable: false };
    previous = image;
  }
  return { image: previous, isUnstable: true };
};
