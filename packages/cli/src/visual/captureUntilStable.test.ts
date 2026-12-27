import { expect, test } from "vitest";
import { captureUntilStable } from "./captureUntilStable.ts";

const run = async (images: string[]) => {
  let captures = 0;
  const { image, isUnstable } = await captureUntilStable({
    capture: () => Promise.resolve(Buffer.from(images[captures++] ?? "none")),
    wait: () => Promise.resolve(),
    maxAttempts: images.length,
  });
  return { image: image.toString(), isUnstable, captures };
};

test("stops at the first image seen twice in a row", async () => {
  expect(await run(["loading", "done", "done", "later"])).toEqual({
    image: "done",
    isUnstable: false,
    captures: 3,
  });
});

test("an image that comes back later is not stable", async () => {
  expect(await run(["a", "b", "a", "b"])).toEqual({
    image: "b",
    isUnstable: true,
    captures: 4,
  });
});
