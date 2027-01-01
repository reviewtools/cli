import { setTimeout } from "node:timers/promises";
import type {
  CommitReports,
  CreatedReport,
  MetricReportInput,
  MetricReportView,
  PullRequestCommentInput,
  ReportView,
  VisualReportInput,
} from "@reviewtools/shared";
import { CliError } from "../CliError.ts";
import { LimitReachedError } from "../LimitReachedError.ts";
import type { Credentials } from "./credentials.ts";

const maxAttempts = 3;
const requestTimeoutMs = 60_000;
/** How long a busy server is waited for, over all the attempts of a request. */
const maxBusyMs = 10 * 60_000;

/** Each rejects with a `LimitReachedError` when the server takes no more. */
export interface ApiClient {
  /**
   * Rejects when the server does not know who asks, or takes nothing from them:
   * said before the long work, not after.
   */
  checkAccess: (commit: string) => Promise<void>;
  createReport: (input: VisualReportInput) => Promise<CreatedReport>;
  sendImage: (params: SendImageParams) => Promise<void>;
  finishReport: (reportId: string) => Promise<void>;
  getReport: (reportId: string) => Promise<ReportView>;
  /** Compared at once. */
  createMetricReport: (input: MetricReportInput) => Promise<MetricReportView>;
  sendComment: (input: PullRequestCommentInput) => Promise<void>;
  /** What the reports of a commit say now. */
  getCommitReports: (commit: string) => Promise<CommitReports>;
  /** Undefined when the server does not have it, or not any more. */
  getImage: (image: StoredImage) => Promise<Buffer | undefined>;
}

export type StoredImage =
  /** Where two images differ. */
  | { kind: "diff"; baseHash: string; headHash: string }
  | { kind: "snapshot"; hash: string };

interface SendImageParams {
  reportId: string;
  hash: string;
  image: Buffer;
}

interface CreateApiClientParams {
  serverUrl: string;
  credentials: Credentials;
  /** Before the second attempt; doubles for the next one. */
  retryDelayMs?: number;
}

interface RequestBody {
  type: string;
  content: BodyInit;
}

interface RequestParams {
  method: "GET" | "POST" | "PUT";
  path: string;
  body?: RequestBody;
}

const toJsonBody = (input: object): RequestBody => ({
  type: "application/json",
  content: JSON.stringify(input),
});

/** What a server that asks to slow down wants, in milliseconds. */
const readRetryAfter = ({ status, headers }: Response): number | undefined => {
  if (status !== 429 && status !== 503) return undefined;
  const seconds = Number(headers.get("retry-after") ?? Number.NaN);
  return Number.isFinite(seconds) && seconds >= 0 ? seconds * 1000 : undefined;
};

/** What the server says of a limit, if it says which one. */
const readReason = (answer: string): string | undefined => {
  try {
    const { message } = JSON.parse(answer) as { message?: unknown };
    return typeof message === "string" && message !== ""
      ? message.slice(0, 300)
      : undefined;
  } catch {
    return undefined;
  }
};

/**
 * Sending a request again is harmless: a failed one is tried up to three times,
 * and as long as it takes when the server says when to come back.
 */
export const createApiClient = ({
  serverUrl,
  credentials,
  retryDelayMs = 1000,
}: CreateApiClientParams): ApiClient => {
  const baseUrl = new URL("/api/cli", serverUrl).href;

  const send = (
    { method, path, body }: RequestParams,
    token: string,
  ): Promise<Response> =>
    fetch(`${baseUrl}${path}`, {
      method,
      headers: {
        authorization: `Bearer ${token}`,
        ...(body ? { "content-type": body.type } : {}),
      },
      ...(body ? { body: body.content } : {}),
      // The token goes to the server it was given for, and nowhere else.
      redirect: "error",
      signal: AbortSignal.timeout(requestTimeoutMs),
    });

  /** A token that may be renewed is, once, when the server refuses it. */
  const sendSigned = async (params: RequestParams): Promise<Response> => {
    const token = await credentials.read();
    const response = await send(params, token);
    if (response.status !== 401 || !credentials.forget) return response;
    credentials.forget(token);
    return send(params, await credentials.read());
  };

  const request = async (params: RequestParams): Promise<Response> => {
    let busyMs = 0;
    for (let attempt = 1; ; attempt++) {
      const isLast = attempt === maxAttempts;
      try {
        const response = await sendSigned(params);
        const retryAfterMs = readRetryAfter(response);
        if (retryAfterMs !== undefined && busyMs + retryAfterMs <= maxBusyMs) {
          // One second at least: "now" must not become a loop.
          const waitMs = Math.max(retryAfterMs, retryDelayMs);
          busyMs += waitMs;
          attempt = 0;
          await setTimeout(waitMs);
          continue;
        }
        if (response.status < 500 || isLast) return response;
      } catch (error) {
        // There is no token to send.
        if (error instanceof CliError) throw error;
        if (isLast) {
          throw new CliError(`${serverUrl} does not answer`, { cause: error });
        }
      }
      await setTimeout(retryDelayMs * 2 ** (attempt - 1));
    }
  };

  const expectOk = async (response: Response): Promise<Response> => {
    if (response.ok) return response;
    if (response.status === 402) {
      throw new LimitReachedError(readReason(await response.text()));
    }
    if (response.status === 401) {
      throw new CliError(credentials.refusedMessage);
    }
    if (response.status === 429 || response.status === 503) {
      throw new CliError(`${serverUrl} is too busy: try again later`);
    }
    const answer = await response.text();
    throw new CliError(
      `The server refused the request: ${response.status} ${answer.slice(0, 200)}`,
    );
  };

  return {
    checkAccess: async (commit) => {
      const response = await request({
        method: "GET",
        path: `/commits/${commit}`,
      });
      await expectOk(response);
    },

    createReport: async (input) => {
      const response = await request({
        method: "POST",
        path: "/visual-reports",
        body: toJsonBody(input),
      });
      await expectOk(response);
      return (await response.json()) as CreatedReport;
    },

    sendImage: async ({ reportId, hash, image }) => {
      const response = await request({
        method: "PUT",
        path: `/visual-reports/${reportId}/images/${hash}`,
        body: { type: "image/png", content: new Uint8Array(image) },
      });
      await expectOk(response);
    },

    finishReport: async (reportId) => {
      const response = await request({
        method: "POST",
        path: `/visual-reports/${reportId}/finish`,
      });
      await expectOk(response);
    },

    getReport: async (reportId) => {
      const response = await request({
        method: "GET",
        path: `/visual-reports/${reportId}`,
      });
      await expectOk(response);
      return (await response.json()) as ReportView;
    },

    createMetricReport: async (input) => {
      const response = await request({
        method: "POST",
        path: "/metric-reports",
        body: toJsonBody(input),
      });
      await expectOk(response);
      return (await response.json()) as MetricReportView;
    },

    sendComment: async (input) => {
      const response = await request({
        method: "PUT",
        path: "/comments",
        body: toJsonBody(input),
      });
      await expectOk(response);
    },

    getCommitReports: async (commit) => {
      const response = await request({
        method: "GET",
        path: `/commits/${commit}`,
      });
      await expectOk(response);
      return (await response.json()) as CommitReports;
    },

    getImage: async (image) => {
      const response = await request({
        method: "GET",
        path:
          image.kind === "snapshot"
            ? `/images/${image.hash}`
            : `/diffs/${image.baseHash}/${image.headHash}`,
      });
      if (response.status === 404) return undefined;
      await expectOk(response);
      return Buffer.from(await response.arrayBuffer());
    },
  };
};
