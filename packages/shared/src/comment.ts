/** A section of the comment of a pull request, written by its CI. */
export interface PullRequestCommentInput {
  pullRequest: number;
  /** Sent again under the same key, it replaces the one before. */
  key: string;
  title?: string;
  /** Markdown. */
  body: string;
}

export const commentLimits = {
  keyLength: 50,
  titleLength: 100,
  bodyLength: 20_000,
} as const;

const keyRegex = /^[\w.-]+$/;

export const isCommentKey = (value: unknown): value is string =>
  typeof value === "string" &&
  value.length <= commentLimits.keyLength &&
  keyRegex.test(value);
