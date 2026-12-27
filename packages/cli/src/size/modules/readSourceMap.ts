import { readFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { CliError } from "../../CliError.ts";
import type { MappedLines } from "./parseSourceMap.ts";
import { parseSourceMap } from "./parseSourceMap.ts";

export interface FoundSourceMap {
  lines: MappedLines;
  /** Where its relative paths start from. */
  directory: string;
}

interface SourceMapFile {
  path: string;
  json: string;
}

const urlComment = "//# sourceMappingURL=";

const readIfThere = async (
  path: string,
): Promise<SourceMapFile | undefined> => {
  try {
    return { path, json: await readFile(path, "utf8") };
  } catch {
    return undefined;
  }
};

const readDataUrl = (url: string): string => {
  const [head = "", data = ""] = url.split(/,(.*)/s);
  return head.endsWith(";base64")
    ? Buffer.from(data, "base64").toString()
    : decodeURIComponent(data);
};

/** The map a file names, inline or beside it; one on a server is not read. */
const readNamedMap = async (
  path: string,
  content: string,
): Promise<SourceMapFile | undefined> => {
  const start = content.lastIndexOf(urlComment);
  if (start === -1) return undefined;
  const [url = ""] = content.slice(start + urlComment.length).split(/\s/, 1);
  if (url.startsWith("data:")) return { path, json: readDataUrl(url) };
  if (url === "" || /^(?:[a-z][\w+.-]*:|\/\/)/i.test(url)) return undefined;
  return readIfThere(
    resolve(dirname(path), decodeURIComponent(url.replace(/[?#].*$/, ""))),
  );
};

/** Undefined when the file has none. */
export const readSourceMap = async (
  path: string,
  content: string,
): Promise<FoundSourceMap | undefined> => {
  try {
    const file =
      (await readIfThere(`${path}.map`)) ?? (await readNamedMap(path, content));
    if (!file) return undefined;
    return { lines: parseSourceMap(file.json), directory: dirname(file.path) };
  } catch (error) {
    throw new CliError(`Cannot read the source map of ${path}`, {
      cause: error,
    });
  }
};
