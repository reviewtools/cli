import { expect, test } from "vitest";
import { readServer } from "./readServer.ts";

const url = { REVIEWTOOLS_URL: "https://reviewtools.example" };
const identity = {
  GITHUB_ACTIONS: "true",
  ACTIONS_ID_TOKEN_REQUEST_URL: "https://actions.example/token?v=2",
  ACTIONS_ID_TOKEN_REQUEST_TOKEN: "request",
};

test("the token of the repository wins over the identity of the job", async () => {
  const { serverUrl, credentials } = readServer({
    ...url,
    ...identity,
    REVIEWTOOLS_TOKEN: "secret",
  });
  expect(serverUrl).toBe("https://reviewtools.example");
  expect(await credentials.read()).toBe("secret");
  expect(credentials.forget).toBe(undefined);
});

test("an empty token, as a secret that is not set, leaves the identity", () => {
  const { credentials } = readServer({
    ...url,
    ...identity,
    REVIEWTOOLS_TOKEN: "",
  });
  expect(credentials.forget).toBeTypeOf("function");
});

test.each([
  [{}, "REVIEWTOOLS_URL must be the url of the server"],
  [url, /^REVIEWTOOLS_TOKEN is missing: .*`id-token: write`\.$/],
  [
    { ...url, GITHUB_ACTIONS: "true" },
    /permissions:\n {2}contents: read\n {2}id-token: write\n\nOr set REVIEWTOOLS_TOKEN/,
  ],
])("says how to sign in, case %#", (env, message) => {
  expect(() => readServer(env)).toThrow(message);
});
