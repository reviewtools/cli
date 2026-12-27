import { parseArgs } from "node:util";
import { commentLimits, isCommentKey } from "@reviewtools/shared";
import type { CommandDefinition } from "../command/CommandDefinition.ts";
import { environmentUsage } from "../command/environmentUsage.ts";
import { parsePullRequest } from "../command/parsePullRequest.ts";

export type CommentSource =
  | { kind: "file"; path: string }
  | { kind: "stdin" }
  | { kind: "text"; text: string };

export interface CommentCommand {
  name: "comment";
  key: string;
  title: string | undefined;
  /** That of the event of GitHub Actions when it is not given. */
  pullRequest: number | undefined;
  source: CommentSource;
}

const parseTitle = (title: string | undefined): string | undefined => {
  if (title === undefined) return undefined;
  if (
    title.trim() === "" ||
    title.length > commentLimits.titleLength ||
    /[\n\r]/.test(title)
  ) {
    throw new TypeError(
      `--title must be one line of 1 to ${commentLimits.titleLength} characters`,
    );
  }
  return title;
};

const parseSource = (
  body: string | undefined,
  file: string | undefined,
): CommentSource => {
  if (body !== undefined && file === undefined) {
    return { kind: "text", text: body };
  }
  if (file !== undefined && body === undefined) {
    return file === "-" ? { kind: "stdin" } : { kind: "file", path: file };
  }
  throw new TypeError("Give either --body or --file");
};

export const commentDefinition: CommandDefinition<CommentCommand> = {
  summary: "Writes a section of the comment of a pull request",
  usage: `Usage: reviewtools comment --key <key> [options] (--body <text> | --file <path>)

Writes a section of the one comment reviewtools keeps on a pull request. Sent
again under the same key, it replaces the one before. Outside a pull request, it
does nothing.

Options:
  --key <key>
    Names the section: letters, digits, ".", "_" and "-".
  --title <title>
    Shown above the section.
  --body <text>
    The section, in Markdown.
  --file <path>
    A file that holds it, or - for the standard input.
  --pull-request <number>
    That of the GitHub Actions run by default.

${environmentUsage}`,
  parse: (args) => {
    const { values } = parseArgs({
      args,
      options: {
        key: { type: "string" },
        title: { type: "string" },
        "pull-request": { type: "string" },
        body: { type: "string" },
        file: { type: "string" },
      },
    });
    const { key } = values;
    if (!isCommentKey(key)) {
      throw new TypeError(
        `--key must have 1 to ${commentLimits.keyLength} letters, digits, ".", "_" or "-"`,
      );
    }
    return {
      name: "comment",
      key,
      title: parseTitle(values.title),
      pullRequest: parsePullRequest(values["pull-request"]),
      source: parseSource(values.body, values.file),
    };
  },
};
