import { createReadStream } from "node:fs";
import { lstat } from "node:fs/promises";
import { pipeline } from "node:stream/promises";
import { constants, createBrotliCompress, createGzip } from "node:zlib";

export type Compression = "brotli" | "gzip" | "none";

export const compressions: readonly Compression[] = ["gzip", "brotli", "none"];

export const isCompression = (value: string): value is Compression =>
  (compressions as readonly string[]).includes(value);

/** At their best, as files compressed once and served many times. */
const compressors = {
  brotli: () => createBrotliCompress(),
  gzip: () => createGzip({ level: constants.Z_BEST_COMPRESSION }),
};

/** In bytes. */
export const measureFile = async (
  path: string,
  compression: Compression,
): Promise<number> => {
  if (compression === "none") return (await lstat(path)).size;
  let size = 0;
  await pipeline(
    createReadStream(path),
    compressors[compression](),
    async (chunks: AsyncIterable<Buffer>) => {
      for await (const chunk of chunks) size += chunk.length;
    },
  );
  return size;
};
