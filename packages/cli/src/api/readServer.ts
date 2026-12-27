import { CliError } from "../CliError.ts";

export interface Server {
  serverUrl: string;
  token: string;
}

export const readServer = (env: NodeJS.ProcessEnv): Server => {
  const { REVIEWTOOLS_URL: serverUrl, REVIEWTOOLS_TOKEN: token } = env;
  if (!serverUrl || !URL.canParse(serverUrl)) {
    throw new CliError("REVIEWTOOLS_URL must be the url of the server");
  }
  if (!token) throw new CliError("REVIEWTOOLS_TOKEN is missing");
  return { serverUrl, token };
};
