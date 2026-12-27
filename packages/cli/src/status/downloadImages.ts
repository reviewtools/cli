import { mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import type {
  CommitReport,
  CommitReports,
  NumbersReport,
  StoriesReport,
  StoryChange,
} from "@reviewtools/shared";
import type { ApiClient, StoredImage } from "../api/createApiClient.ts";
import { mapInParallel } from "../files/mapInParallel.ts";
import { getImageName } from "./getImageName.ts";

const parallelDownloads = 6;

const sides = ["before", "after", "diff"] as const;

/** Absolute paths; null for an image there is none of. */
export type ChangeFiles = Record<(typeof sides)[number], string | null>;

export interface DownloadedChange extends StoryChange {
  files: ChangeFiles;
}

export interface DownloadedStoriesReport extends StoriesReport {
  changes: DownloadedChange[];
}

export interface DownloadedReports extends CommitReports {
  reports: (DownloadedStoriesReport | NumbersReport)[];
}

const listImages = ({
  baseHash,
  headHash,
  hasDiff,
}: StoryChange): Record<(typeof sides)[number], StoredImage | undefined> => ({
  before: baseHash === null ? undefined : { kind: "snapshot", hash: baseHash },
  after: headHash === null ? undefined : { kind: "snapshot", hash: headHash },
  diff:
    hasDiff && baseHash !== null && headHash !== null
      ? { kind: "diff", baseHash, headHash }
      : undefined,
});

const getImageKey = (image: StoredImage): string =>
  image.kind === "snapshot"
    ? image.hash
    : `${image.baseHash}/${image.headHash}`;

interface Download {
  image: StoredImage;
  path: string;
}

/** Once each: named after the first change that shows it. */
const listDownloads = (
  reports: readonly CommitReport[],
  directory: string,
): Map<string, Download> => {
  const downloads = new Map<string, Download>();
  for (const report of reports) {
    if (report.tool !== "visual") continue;
    for (const change of report.changes) {
      const name = getImageName({ project: report.project, ...change });
      const images = listImages(change);
      for (const side of sides) {
        const image = images[side];
        if (!image || downloads.has(getImageKey(image))) continue;
        downloads.set(getImageKey(image), {
          image,
          path: join(directory, `${name}.${side}.png`),
        });
      }
    }
  }
  return downloads;
};

interface DownloadImagesParams {
  client: Pick<ApiClient, "getImage">;
  commitReports: CommitReports;
  /** Absolute. */
  directory: string;
}

/** Writes the images of every change, and adds their paths to the reports. */
export const downloadImages = async ({
  client,
  commitReports,
  directory,
}: DownloadImagesParams): Promise<DownloadedReports> => {
  const downloads = listDownloads(commitReports.reports, directory);
  if (downloads.size > 0) await mkdir(directory, { recursive: true });
  const written = new Map(
    await mapInParallel({
      items: [...downloads],
      parallel: parallelDownloads,
      run: async ([key, { image, path }]) => {
        const file = await client.getImage(image);
        if (file) await writeFile(path, file);
        return [key, file ? path : null] as const;
      },
    }),
  );
  const getPath = (image: StoredImage | undefined): string | null =>
    image ? (written.get(getImageKey(image)) ?? null) : null;

  return {
    ...commitReports,
    reports: commitReports.reports.map((report) =>
      report.tool === "visual"
        ? {
            ...report,
            changes: report.changes.map((change) => {
              const { before, after, diff } = listImages(change);
              return {
                ...change,
                files: {
                  before: getPath(before),
                  after: getPath(after),
                  diff: getPath(diff),
                },
              };
            }),
          }
        : report,
    ),
  };
};
