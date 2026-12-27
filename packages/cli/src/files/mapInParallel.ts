interface MapInParallelParams<Item, Result> {
  items: readonly Item[];
  parallel: number;
  run: (item: Item) => Promise<Result>;
}

/** In the order of the items, with this many at most in progress. */
export const mapInParallel = async <Item, Result>({
  items,
  parallel,
  run,
}: MapInParallelParams<Item, Result>): Promise<Result[]> => {
  const results: Result[] = [];
  const remaining = items.entries();
  const runRemaining = async (): Promise<void> => {
    for (const [index, item] of remaining) results[index] = await run(item);
  };
  // They share the iterator: each takes the next item once done with its own.
  await Promise.all(Array.from({ length: parallel }, runRemaining));
  return results;
};
