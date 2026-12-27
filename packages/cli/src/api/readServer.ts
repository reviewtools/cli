import { CliError } from "../CliError.ts";
import { createIdentityCredentials } from "./createIdentityCredentials.ts";
import type { Credentials } from "./credentials.ts";
import { createSecretCredentials } from "./credentials.ts";

export interface Server {
  serverUrl: string;
  credentials: Credentials;
}

const missingPermission = `This job cannot sign in. Give it the permission to identify itself:

permissions:
  contents: read
  id-token: write

Or set REVIEWTOOLS_TOKEN to the token of the repository.`;

const missingToken =
  "REVIEWTOOLS_TOKEN is missing: set it to the token of the repository. Only GitHub Actions can do without it, with the permission `id-token: write`.";

const readCredentials = (
  env: NodeJS.ProcessEnv,
  serverUrl: string,
): Credentials => {
  const {
    REVIEWTOOLS_TOKEN: token,
    ACTIONS_ID_TOKEN_REQUEST_URL: requestUrl,
    ACTIONS_ID_TOKEN_REQUEST_TOKEN: requestToken,
  } = env;
  if (token) return createSecretCredentials(token);
  if (requestUrl && requestToken) {
    return createIdentityCredentials({ requestUrl, requestToken, serverUrl });
  }
  throw new CliError(env.GITHUB_ACTIONS ? missingPermission : missingToken);
};

/** Where to send, and how to sign in there. */
export const readServer = (env: NodeJS.ProcessEnv): Server => {
  const { REVIEWTOOLS_URL: serverUrl } = env;
  if (!serverUrl || !URL.canParse(serverUrl)) {
    throw new CliError("REVIEWTOOLS_URL must be the url of the server");
  }
  return { serverUrl, credentials: readCredentials(env, serverUrl) };
};
