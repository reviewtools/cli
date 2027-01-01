/** What the server takes no more of. Told, and never a reason to fail a CI. */
export class LimitReachedError extends Error {
  override name = "LimitReachedError";

  constructor(reason = "the limit is reached") {
    super(`Not sent: ${reason}`);
  }
}
