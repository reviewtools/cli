import { createHash } from "node:crypto";

/** A file system takes 255 bytes; the rest is for what is added to it. */
const maxLength = 180;

interface GetImageNameParams {
  project: string;
  storyId: string;
  variantKey: string;
}

/**
 * Names the images of a change in one directory, on any file system: no path,
 * no reserved character, and no two names that only differ by their case. What
 * had to be changed for that is told apart by a digest.
 */
export const getImageName = ({
  project,
  storyId,
  variantKey,
}: GetImageNameParams): string => {
  const name = [project, storyId, variantKey].join("--");
  const safeName = name
    .toLowerCase()
    .replaceAll(/[^\w-]/g, "_")
    .slice(0, maxLength);
  // The story has "--" of its own: elsewhere, two names could read the same.
  const isAmbiguous = project.includes("--") || variantKey.includes("--");
  if (safeName === name && !isAmbiguous) return name;
  const digest = createHash("sha256")
    .update(JSON.stringify([project, storyId, variantKey]))
    .digest("hex")
    .slice(0, 10);
  return `${safeName}.${digest}`;
};
