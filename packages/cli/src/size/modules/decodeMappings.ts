export interface Segment<Source> {
  /** Where it starts on its line of the generated file. */
  column: number;
  /** Undefined for what the bundler wrote itself. */
  source: Source | undefined;
}

const digits = new Map(
  [..."ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/"].map(
    (character, value) => [character.codePointAt(0)!, value],
  ),
);
const comma = 44;
const semicolon = 59;

/**
 * The `mappings` of a source map, line by line: which source each part comes
 * from, by its index. The positions in the sources are left out, and so is a
 * segment that carries on with the source of the one before.
 */
export const decodeMappings = (mappings: string): Segment<number>[][] => {
  let line: Segment<number>[] = [];
  const lines = [line];
  let column = 0;
  let source = 0;
  let field = 0;

  const endSegment = (): void => {
    if (field > 0) {
      const segment = { column, source: field > 1 ? source : undefined };
      const last = line.at(-1);
      if (!last || last.source !== segment.source) line.push(segment);
    }
    field = 0;
  };

  let value = 0;
  let shift = 0;
  for (let index = 0; index < mappings.length; index++) {
    const code = mappings.charCodeAt(index);
    if (code === comma || code === semicolon) {
      endSegment();
      if (code === semicolon) {
        line = [];
        lines.push(line);
        column = 0;
      }
      continue;
    }
    const digit = digits.get(code);
    if (digit === undefined) throw new TypeError("Not the mappings of a map");
    // Five bits at a time, the lowest first; the sixth says there are more.
    value += (digit & 31) * 2 ** shift;
    shift += 5;
    if (digit & 32) continue;
    // The lowest bit is the sign.
    const change = value % 2 === 1 ? -Math.floor(value / 2) : value / 2;
    if (field === 0) column += change;
    else if (field === 1) source += change;
    field++;
    value = 0;
    shift = 0;
  }
  endSegment();
  return lines;
};
