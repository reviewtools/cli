const units: Record<string, number> = {
  "": 1,
  b: 1,
  kb: 1e3,
  mb: 1e6,
  gb: 1e9,
  tb: 1e12,
};

/** As `300kB`, `1.5MB` or `500`, in decimal units; undefined when it is not. */
export const parseByteSize = (value: string): number | undefined => {
  const [, amount, unit = ""] =
    /^(\d+(?:\.\d+)?) ?([a-z]*)$/i.exec(value.trim()) ?? [];
  const bytes = units[unit.toLowerCase()];
  if (amount === undefined || bytes === undefined) return undefined;
  const size = Math.round(Number(amount) * bytes);
  return size <= Number.MAX_SAFE_INTEGER ? size : undefined;
};
