import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { createApiClient } from "./createApiClient.ts";
import { createIdentityCredentials } from "./createIdentityCredentials.ts";

const requestUrl = "https://actions.example/token?api-version=2.0";

const createToken = (id: string, lifeMs: number): string => {
  const exp = Math.floor((Date.now() + lifeMs) / 1000);
  const payload = Buffer.from(JSON.stringify({ id, exp }));
  return `header.${payload.toString("base64url")}.signature`;
};

const create = () =>
  createIdentityCredentials({
    requestUrl,
    requestToken: "request-secret",
    serverUrl: "https://reviewtools.example/some/path",
    retryDelayMs: 0,
  });

const fetchMock = vi.fn<typeof fetch>();

const answerTokens = (...tokens: string[]): void => {
  for (const value of tokens) {
    fetchMock.mockResolvedValueOnce(Response.json({ value }));
  }
};

beforeEach(() => {
  vi.stubGlobal("fetch", fetchMock);
  vi.spyOn(console, "error").mockReturnValue();
  vi.spyOn(console, "log").mockReturnValue();
});

afterEach(() => {
  fetchMock.mockReset();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

test("asks GitHub for a token meant for the server, and masks it", async () => {
  const token = createToken("1", 300_000);
  answerTokens(token);
  expect(await create().read()).toBe(token);
  const [url, init] = fetchMock.mock.calls[0]!;
  expect(String(url)).toBe(
    `${requestUrl}&audience=https%3A%2F%2Freviewtools.example`,
  );
  expect(init).toMatchObject({
    headers: { authorization: "bearer request-secret" },
    redirect: "error",
  });
  expect(vi.mocked(console.error).mock.calls).toEqual([
    [`::add-mask::${token}`],
  ]);
  // It may be the JSON of a report.
  expect(console.log).not.toHaveBeenCalled();
});

test("calls made at the same time share one request", async () => {
  const token = createToken("1", 300_000);
  answerTokens(token);
  const credentials = create();
  expect(await Promise.all([credentials.read(), credentials.read()])).toEqual([
    token,
    token,
  ]);
  expect(await credentials.read()).toBe(token);
  expect(fetchMock).toHaveBeenCalledTimes(1);
});

test.each([
  ["is about to expire", createToken("1", 50_000)],
  ["does not say when it expires", "opaque"],
])("another one is asked for when it %s", async (_, token) => {
  const next = createToken("2", 300_000);
  answerTokens(token, next);
  const credentials = create();
  expect(await credentials.read()).toBe(token);
  expect(await credentials.read()).toBe(next);
});

test("tries again, then says what to do without any secret", async () => {
  fetchMock
    .mockRejectedValueOnce(new Error("request-secret"))
    .mockResolvedValue(new Response("request-secret", { status: 500 }));
  const credentials = create();
  await expect(credentials.read()).rejects.toThrow(
    /^GitHub gave no identity token \(status 500\): run the job again, or set REVIEWTOOLS_TOKEN$/,
  );
  expect(fetchMock).toHaveBeenCalledTimes(3);
  // A failure is not kept.
  const token = createToken("1", 300_000);
  answerTokens(token);
  expect(await credentials.read()).toBe(token);
});

test("the token of the request never leaves without https", () => {
  expect(() =>
    createIdentityCredentials({
      requestUrl: "http://actions.example/token",
      requestToken: "request-secret",
      serverUrl: "https://reviewtools.example",
    }),
  ).toThrow("ACTIONS_ID_TOKEN_REQUEST_URL must be an https url");
});

test("a refused token is replaced once, then the server is right", async () => {
  const [first, second] = [
    createToken("1", 300_000),
    createToken("2", 300_000),
  ];
  answerTokens(first);
  fetchMock.mockResolvedValueOnce(new Response("{}", { status: 401 }));
  answerTokens(second);
  fetchMock.mockResolvedValueOnce(new Response("{}", { status: 401 }));
  const client = createApiClient({
    serverUrl: "https://reviewtools.example",
    credentials: create(),
    retryDelayMs: 0,
  });
  await expect(client.finishReport("report")).rejects.toThrow(
    "does not know this repository: install its GitHub App on it",
  );
  expect(
    fetchMock.mock.calls
      .filter(([url]) => String(url).startsWith("https://reviewtools.example"))
      .map(([, init]) => new Headers(init?.headers).get("authorization")),
  ).toEqual([`Bearer ${first}`, `Bearer ${second}`]);
});
