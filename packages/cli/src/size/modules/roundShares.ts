/** To whole bytes that still add up to the total, itself a whole number. */
export const roundShares = (
  shares: ReadonlyMap<string, number>,
  total: number,
): Map<string, number> => {
  const rounded = new Map(
    [...shares].map(([name, share]) => [name, Math.floor(share)]),
  );
  let missing = total - [...rounded.values()].reduce((a, b) => a + b, 0);
  const byRemainder = [...shares].toSorted(
    ([, a], [, b]) => b - Math.floor(b) - (a - Math.floor(a)),
  );
  for (const [name] of byRemainder) {
    if (missing <= 0) break;
    rounded.set(name, rounded.get(name)! + 1);
    missing--;
  }
  return rounded;
};
