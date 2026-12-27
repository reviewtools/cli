import type { Readable } from "node:stream";
import { text } from "node:stream/consumers";
import { commentLimits } from "@reviewtools/shared";
import { CliError } from "../CliError.ts";
import { createApiClient } from "../api/createApiClient.ts";
import { limitReachedMessage } from "../api/limitReachedMessage.ts";
import { readServer } from "../api/readServer.ts";
import { readTextFile } from "../files/readTextFile.ts";
import { readPullRequest } from "../git/readPullRequest.ts";
import type { RunContext } from "../report/createMetricReporter.ts";
import type { CommentCommand, CommentSource } from "./parseComment.ts";

interface RunCommentParams extends CommentCommand, RunContext {
  stdin: Readable;
}

const readBody = (
  source: CommentSource,
  { cwd, stdin }: Pick<RunCommentParams, "cwd" | "stdin">,
): Promise<string> | string => {
  if (source.kind === "text") return source.text;
  return source.kind === "stdin" ? text(stdin) : readTextFile(cwd, source.path);
};

export const runComment = async ({
  cwd,
  env,
  stdin,
  key,
  title,
  pullRequest: givenPullRequest,
  source,
}: RunCommentParams): Promise<void> => {
  const pullRequest = givenPullRequest ?? readPullRequest(env)?.number;
  if (pullRequest === undefined) {
    console.log("No pull request: nothing to comment.");
    return;
  }
  const client = createApiClient(readServer(env));
  const body = await readBody(source, { cwd, stdin });
  if (body.trim() === "") throw new CliError("The comment is empty");
  if (body.length > commentLimits.bodyLength) {
    throw new CliError(
      `The comment has ${body.length} characters, over the limit of ${commentLimits.bodyLength}`,
    );
  }
  const isSent = await client.sendComment({
    pullRequest,
    key,
    ...(title === undefined ? {} : { title }),
    body,
  });
  if (isSent) console.log(`Commented on the pull request ${pullRequest}`);
  else console.warn(limitReachedMessage);
};
