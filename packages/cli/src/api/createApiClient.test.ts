import { afterEach, expect, test, vi } from "vitest";
import type { VisualReportInput } from "@reviewtools/shared";
import { LimitReachedError } from "../LimitReachedError.ts";
import { createApiClient } from "./createApiClient.ts";
import { createSecretCredentials } from "./credentials.ts";

const client = createApiClient({
  serverUrl: "https://reviewtools.example",
  credentials: createSecretCredentials("secret"),
  retryDelayMs: 0,
});

const answer = (...responses: (Error | Response)[]) => {
  const fetchMock = vi.fn<typeof fetch>(() => {
    const response = responses.shift();
    return response instanceof Error
      ? Promise.reject(response)
      : Promise.resolve(response ?? new Response(undefined, { status: 500 }));
  });
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
};

afterEach(() => {
  vi.unstubAllGlobals();
});

test("tries again when the server is restarting", async () => {
  const fetchMock = answer(
    new Error("connection refused"),
    new Response(undefined, { status: 502 }),
    new Response(undefined, { status: 202 }),
  );
  await client.finishReport("report");
  expect(fetchMock).toHaveBeenCalledTimes(3);
  expect(fetchMock).toHaveBeenLastCalledWith(
    "https://reviewtools.example/api/cli/visual-reports/report/finish",
    expect.objectContaining({ method: "POST" }),
  );
});

const busy = (retryAfter: string): Response =>
  new Response("{}", { status: 503, headers: { "retry-after": retryAfter } });

test("waits as long as a busy server asks", async () => {
  const fetchMock = answer(
    ...Array.from({ length: 5 }, () => busy("0")),
    new Response(undefined, { status: 202 }),
  );
  await client.finishReport("report");
  expect(fetchMock).toHaveBeenCalledTimes(6);
});

test("does not wait for hours", async () => {
  const fetchMock = answer(busy("7200"), busy("7200"), busy("7200"));
  await expect(client.finishReport("report")).rejects.toThrow(
    "https://reviewtools.example is too busy: try again later",
  );
  expect(fetchMock).toHaveBeenCalledTimes(3);
});

test("a refusal is not sent again", async () => {
  const fetchMock = answer(new Response("{}", { status: 401 }));
  await expect(client.finishReport("report")).rejects.toThrow(
    "REVIEWTOOLS_TOKEN is not the token of a repository",
  );
  expect(fetchMock).toHaveBeenCalledTimes(1);
});

test("says before the captures who has no access, and who is over a limit", async () => {
  answer(
    new Response("{}", { status: 401 }),
    new Response("{}", { status: 402 }),
    new Response("{}"),
  );
  await expect(client.checkAccess("abc")).rejects.toThrow(
    "REVIEWTOOLS_TOKEN is not the token of a repository",
  );
  await expect(client.checkAccess("abc")).rejects.toThrow(LimitReachedError);
  await client.checkAccess("abc");
});

test("says which limit a report is over, when the server does", async () => {
  const input: VisualReportInput = {
    commit: "1".repeat(40),
    branch: "main",
    ancestors: [],
    project: "ui",
    snapshots: [],
    failures: [],
  };
  answer(
    new Response('{"message":"come back tomorrow"}', { status: 402 }),
    new Response("no json", { status: 402 }),
  );
  await expect(client.createReport(input)).rejects.toThrow(
    new LimitReachedError("come back tomorrow"),
  );
  await expect(client.createReport(input)).rejects.toThrow(
    new LimitReachedError(),
  );
});

test("says which server does not answer", async () => {
  answer(new Error("1"), new Error("2"), new Error("3"));
  await expect(client.getReport("report")).rejects.toThrow(
    "https://reviewtools.example does not answer",
  );
});

test("a comment can be over a limit", async () => {
  answer(new Response("{}", { status: 402 }));
  await expect(
    client.sendComment({ pullRequest: 12, key: "preview", body: "Ready" }),
  ).rejects.toThrow(LimitReachedError);
});
