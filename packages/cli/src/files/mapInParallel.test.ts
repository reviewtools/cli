import { setTimeout } from "node:timers/promises";
import { expect, test } from "vitest";
import { mapInParallel } from "./mapInParallel.ts";

test("keeps the order, and runs a few at a time", async () => {
  let running = 0;
  let mostRunning = 0;
  const results = await mapInParallel({
    items: [5, 1, 3, 1, 2],
    parallel: 2,
    run: async (delay) => {
      running++;
      mostRunning = Math.max(mostRunning, running);
      await setTimeout(delay);
      running--;
      return delay * 10;
    },
  });
  expect(results).toEqual([50, 10, 30, 10, 20]);
  expect(mostRunning).toBe(2);
});
