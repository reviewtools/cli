/** A story that never comes to its end: the others do not wait for it. */
export class StuckStoryError extends Error {
  override name = "StuckStoryError";
}
