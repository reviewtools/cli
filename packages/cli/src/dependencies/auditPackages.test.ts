import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { auditPackages } from "./auditPackages.ts";

const fetchMock = vi.fn<typeof fetch>();

beforeEach(() => {
  vi.stubGlobal("fetch", fetchMock);
});

afterEach(() => {
  fetchMock.mockReset();
  vi.unstubAllGlobals();
});

const list = (...keys: [name: string, version: string][]) =>
  keys.map(([name, version]) => ({ name, version, isDirect: false }));

const readSent = (): unknown[] =>
  fetchMock.mock.calls.map(([, init]) => JSON.parse(String(init?.body)));

test("a request holds one version of a package, so the answer is about it", async () => {
  fetchMock
    .mockResolvedValueOnce(
      Response.json({
        lodash: [
          {
            id: 1,
            url: "https://github.com/advisories/GHSA-1",
            title: "Prototype pollution",
            severity: "moderate",
            vulnerable_versions: "<4.17.5",
          },
          {
            id: 2,
            url: "http://example.com",
            title: "Injection",
            severity: "critical",
          },
        ],
      }),
    )
    .mockResolvedValueOnce(Response.json({}));
  expect(
    await auditPackages(
      list(["lodash", "4.17.4"], ["lodash", "4.18.0"], ["react", "19.0.0"]),
    ),
  ).toEqual([
    {
      id: 2,
      name: "lodash",
      version: "4.17.4",
      severity: "critical",
      title: "Injection",
    },
    {
      id: 1,
      name: "lodash",
      version: "4.17.4",
      severity: "moderate",
      title: "Prototype pollution",
      url: "https://github.com/advisories/GHSA-1",
    },
  ]);
  expect(fetchMock.mock.calls[0]?.[0]).toBe(
    "https://registry.npmjs.org/-/npm/v1/security/advisories/bulk",
  );
  expect(readSent()).toEqual([
    { lodash: ["4.17.4"], react: ["19.0.0"] },
    { lodash: ["4.18.0"] },
  ]);
});

test("where a package comes from is not told to npm", async () => {
  fetchMock.mockResolvedValue(Response.json({}));
  await auditPackages(
    list(["forked", "git+ssh://git@example.com/a.git#1"], ["a", "1.0.0-rc.1"]),
  );
  expect(readSent()).toEqual([{ a: ["1.0.0-rc.1"] }]);
});

test.each([
  [() => Promise.reject(new Error("offline")), "no answer"],
  [() => Promise.resolve(new Response("", { status: 503 })), "status 503"],
])("no answer is not an empty one, case %#", async (answer, reason) => {
  fetchMock.mockImplementation(answer);
  await expect(auditPackages(list(["a", "1.0.0"]))).rejects.toThrow(
    `npm did not audit the packages (${reason}): try again, or leave --audit out`,
  );
});
