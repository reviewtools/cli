import type { VisualSnapshot } from "@reviewtools/shared";

/** One line per story that failed, whatever the number of its variants. */
export const describeFailures = (
  stories: readonly Pick<VisualSnapshot, "error" | "storyId" | "variantKey">[],
): string[] => {
  const variantsByFailure = new Map<string, string[]>();
  for (const { storyId, variantKey, error } of stories) {
    if (error === undefined) continue;
    const failure = `${storyId}: ${error}`;
    variantsByFailure.set(failure, [
      ...(variantsByFailure.get(failure) ?? []),
      variantKey,
    ]);
  }
  return [...variantsByFailure].map(
    ([failure, variantKeys]) => `${failure} (${variantKeys.join(", ")})`,
  );
};
