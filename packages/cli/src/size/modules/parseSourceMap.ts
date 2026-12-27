import type { Segment } from "./decodeMappings.ts";
import { decodeMappings } from "./decodeMappings.ts";

/** The sources each line of a generated file comes from, by their path. */
export type MappedLines = Segment<string>[][];

interface RawSourceMap {
  mappings?: string;
  sources?: (string | null)[];
  sourceRoot?: string | null;
  /** Several maps in one, each for what follows a position. */
  sections?: { offset: { line: number; column: number }; map: RawSourceMap }[];
}

const isAbsolute = (source: string): boolean =>
  /^(?:[a-z][\w+.-]*:|\/|\0)/i.test(source);

const readLines = ({
  mappings,
  sources = [],
  sourceRoot,
  sections,
}: RawSourceMap): MappedLines => {
  if (sections) return joinSections(sections);
  if (typeof mappings !== "string") throw new TypeError("No mappings");
  const root = sourceRoot ? `${sourceRoot.replace(/\/$/, "")}/` : "";
  const paths = sources.map((source) =>
    source === null || isAbsolute(source)
      ? (source ?? undefined)
      : `${root}${source}`,
  );
  return decodeMappings(mappings).map((segments) =>
    segments.map(({ column, source }) => ({
      column,
      source: source === undefined ? undefined : paths[source],
    })),
  );
};

const joinSections = (
  sections: NonNullable<RawSourceMap["sections"]>,
): MappedLines => {
  const lines: MappedLines = [];
  for (const { offset, map } of sections) {
    // Up to there, and no further, the section before.
    (lines[offset.line] ??= []).push({
      column: offset.column,
      source: undefined,
    });
    for (const [index, segments] of readLines(map).entries()) {
      const line = (lines[offset.line + index] ??= []);
      const start = index === 0 ? offset.column : 0;
      for (const { column, source } of segments) {
        line.push({ column: start + column, source });
      }
    }
  }
  return Array.from(lines, (line) => line ?? []);
};

/** Throws when it is not a source map. */
export const parseSourceMap = (json: string): MappedLines =>
  // Some start with what keeps a browser from running them.
  readLines(JSON.parse(json.replace(/^\)\]\}'[^\n]*\n/, "")) as RawSourceMap);
