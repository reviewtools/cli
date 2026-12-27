import type { MappedLines } from "./parseSourceMap.ts";

/**
 * How many bytes of a generated file come from each source, under undefined for
 * those that come from none.
 */
export const shareBytes = (
  content: string,
  lines: MappedLines,
): Map<string | undefined, number> => {
  const shares = new Map<string | undefined, number>();
  const isAscii = Buffer.byteLength(content) === content.length;
  const add = (source: string | undefined, start: number, end: number) => {
    if (end <= start) return;
    // Columns count characters.
    const bytes = isAscii
      ? end - start
      : Buffer.byteLength(content.slice(start, end));
    shares.set(source, (shares.get(source) ?? 0) + bytes);
  };

  let lineStart = 0;
  for (let index = 0; lineStart < content.length; index++) {
    const newLine = content.indexOf("\n", lineStart);
    const lineEnd = newLine === -1 ? content.length : newLine + 1;
    let start = lineStart;
    let source: string | undefined;
    for (const segment of lines[index] ?? []) {
      const end = Math.min(lineStart + segment.column, lineEnd);
      add(source, start, end);
      start = Math.max(start, end);
      ({ source } = segment);
    }
    add(source, start, lineEnd);
    lineStart = lineEnd;
  }
  return shares;
};
