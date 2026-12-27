import { setTimeout } from "node:timers/promises";
import { CliError } from "../CliError.ts";
import type { Credentials } from "./credentials.ts";

const maxAttempts = 3;
const requestTimeoutMs = 30_000;
/** Before it expires, so that none does on its way. */
const renewalMarginMs = 60_000;

interface CreateIdentityCredentialsParams {
  /** Both given by GitHub Actions to a job that may identify itself. */
  requestUrl: string;
  requestToken: string;
  serverUrl: string;
  /** Before the second attempt; doubles for the next one. */
  retryDelayMs?: number;
}

/** In milliseconds; 0 for a token that does not say it, used once then. */
const readExpiry = (token: string): number => {
  try {
    const payload = Buffer.from(token.split(".")[1] ?? "", "base64url");
    const { exp } = JSON.parse(payload.toString()) as { exp?: unknown };
    return typeof exp === "number" ? exp * 1000 : 0;
  } catch {
    return 0;
  }
};

/**
 * Tokens of GitHub that tell which repository a job runs for. Each lives a few
 * minutes: another one is asked for when it is about to expire.
 */
export const createIdentityCredentials = ({
  requestUrl,
  requestToken,
  serverUrl,
  retryDelayMs = 1000,
}: CreateIdentityCredentialsParams): Credentials => {
  if (!URL.canParse(requestUrl) || new URL(requestUrl).protocol !== "https:") {
    throw new CliError("ACTIONS_ID_TOKEN_REQUEST_URL must be an https url");
  }
  const url = new URL(requestUrl);
  // The server only takes the tokens that were asked for it.
  url.searchParams.append("audience", new URL(serverUrl).origin);

  const request = async (): Promise<string> => {
    for (let attempt = 1; ; attempt++) {
      let reason: string;
      try {
        const response = await fetch(url, {
          headers: { authorization: `bearer ${requestToken}` },
          // The token of the request goes to GitHub, and nowhere else.
          redirect: "error",
          signal: AbortSignal.timeout(requestTimeoutMs),
        });
        if (response.ok) {
          const { value } = (await response.json()) as { value?: unknown };
          if (typeof value === "string" && /^\S+$/.test(value)) return value;
        }
        reason = `status ${response.status}`;
      } catch {
        reason = "no answer";
      }
      if (attempt === maxAttempts) {
        throw new CliError(
          `GitHub gave no identity token (${reason}): run the job again, or set REVIEWTOOLS_TOKEN`,
        );
      }
      await setTimeout(retryDelayMs * 2 ** (attempt - 1));
    }
  };

  let current: { token: string; expiry: number } | undefined;
  /** Shared by the calls that need a token at the same time. */
  let pending: Promise<string> | undefined;

  const renew = async (): Promise<string> => {
    try {
      const token = await request();
      // The runner reads both outputs, and the standard one may be a JSON.
      console.error(`::add-mask::${token}`);
      current = { token, expiry: readExpiry(token) };
      return token;
    } finally {
      pending = undefined;
    }
  };

  return {
    read: () => {
      if (current && Date.now() < current.expiry - renewalMarginMs) {
        return Promise.resolve(current.token);
      }
      pending ??= renew();
      return pending;
    },
    forget: (refusedToken) => {
      // Another call may have replaced it already.
      if (current?.token === refusedToken) current = undefined;
    },
    refusedMessage: `${serverUrl} does not know this repository: install its GitHub App on it, then run the job again`,
  };
};
