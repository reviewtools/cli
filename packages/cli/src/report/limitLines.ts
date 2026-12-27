const maxLines = 20;

/** Enough to read; the page of the report has them all. */
export const limitLines = (lines: readonly string[]): string[] => {
  if (lines.length <= maxLines) return [...lines];
  const shown = lines.slice(0, maxLines - 1);
  return [...shown, `And ${lines.length - shown.length} more`];
};
