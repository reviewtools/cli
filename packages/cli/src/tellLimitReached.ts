import { stripVTControlCharacters } from "node:util";
import type { LimitReachedError } from "./LimitReachedError.ts";

/** A line of the log that starts with `::` is a command for GitHub Actions. */
const escapeAnnotation = (text: string): string =>
  text.replaceAll("%", "%25").replaceAll("\r", "%0D").replaceAll("\n", "%0A");

interface TellLimitReachedParams {
  error: LimitReachedError;
  env: NodeJS.ProcessEnv;
}

/**
 * The job stays green: in GitHub Actions, an annotation says on the page of the
 * run what nobody looks for in the log of a job that passed.
 */
export const tellLimitReached = ({
  error,
  env,
}: TellLimitReachedParams): void => {
  const message = stripVTControlCharacters(error.message);
  console.warn(
    env.GITHUB_ACTIONS === "true"
      ? `::warning title=reviewtools::${escapeAnnotation(message)}`
      : message,
  );
};
