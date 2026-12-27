import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { request } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, expect, test } from "vitest";
import type { DirectoryServer } from "./serveDirectory.ts";
import { serveDirectory } from "./serveDirectory.ts";

let parent: string;
let server: DirectoryServer;

beforeAll(async () => {
  parent = await mkdtemp(join(tmpdir(), "reviewtools-serve-"));
  await mkdir(join(parent, "static"));
  await writeFile(join(parent, "static/iframe.html"), "<p>story</p>");
  await writeFile(join(parent, "secret"), "secret");
  server = await serveDirectory(join(parent, "static"));
});

afterAll(async () => {
  await server.close();
  await rm(parent, { recursive: true });
});

/** `fetch` would resolve the `..` itself, before sending. */
const getStatus = (path: string): Promise<number | undefined> =>
  new Promise((resolve, reject) => {
    request(server.origin, { path }, (response) => {
      response.resume();
      resolve(response.statusCode);
    })
      .on("error", reject)
      .end();
  });

test("serves a file with its type, whatever its query", async () => {
  const response = await fetch(`${server.origin}/iframe.html?id=story`);
  expect(response.headers.get("content-type")).toBe("text/html; charset=utf-8");
  expect(await response.text()).toBe("<p>story</p>");
});

test.each(["/missing", "/", "/../secret", "/%2e%2e/secret", "/%"])(
  "%s is not found",
  async (path) => {
    expect(await getStatus(path)).toBe(404);
  },
);
