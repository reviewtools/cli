import { expect, test } from "vitest";
import { parsePackageLock } from "./parsePackageLock.ts";

/** Whether it is direct, or `dev`. */
type Asked = boolean | "dev";

const parse = (lockfile: object): [string, string, Asked][] =>
  parsePackageLock(JSON.stringify(lockfile), () => []).map(
    ({ name, version, isDirect, isDev }) => [
      name,
      version,
      isDev ? "dev" : isDirect,
    ],
  );

const registry = "https://registry.npmjs.org";

test("reads the packages, and who asks for them", () => {
  expect(
    parse({
      name: "app",
      lockfileVersion: 3,
      requires: true,
      packages: {
        "": {
          name: "app",
          workspaces: ["packages/*"],
          dependencies: {
            react: "^19.0.0",
            "string-width-cjs": "npm:string-width@4",
          },
          devDependencies: { forked: "github:owner/forked" },
        },
        "node_modules/@scope/ui": { resolved: "packages/ui", link: true },
        "node_modules/forked": {
          version: "1.0.0",
          resolved: "git+ssh://git@github.com/owner/forked.git#47ccb63",
        },
        "node_modules/react": {
          version: "19.0.0",
          resolved: `${registry}/react/-/react-19.0.0.tgz`,
          license: "MIT",
        },
        "node_modules/react-dom": { version: "19.0.0" },
        "node_modules/react-dom/node_modules/scheduler": { version: "0.25.0" },
        "node_modules/scheduler": { version: "0.26.0" },
        "node_modules/string-width-cjs": {
          name: "string-width",
          version: "4.2.3",
        },
        "packages/ui": {
          name: "@scope/ui",
          version: "1.0.0",
          dependencies: { scheduler: "*" },
          devDependencies: { react: "^18.0.0" },
          peerDependencies: { react: ">=18" },
        },
        "packages/ui/node_modules/react": { version: "18.3.1" },
      },
    }),
  ).toEqual([
    ["forked", "git+ssh://git@github.com/owner/forked.git#47ccb63", "dev"],
    ["react", "19.0.0", true],
    ["react-dom", "19.0.0", false],
    ["scheduler", "0.25.0", false],
    ["scheduler", "0.26.0", true],
    ["string-width", "4.2.3", true],
    ["react", "18.3.1", "dev"],
  ]);
});

test("never keeps the password of a url", () => {
  expect(
    parse({
      lockfileVersion: 2,
      packages: {
        "node_modules/a": {
          version: "1.0.0",
          resolved: "git+https://user:secret@example.com/a.git#1a2b",
        },
      },
    }),
  ).toEqual([["a", "git+https://example.com/a.git#1a2b", false]]);
});

test.each([
  [
    { lockfileVersion: 1, dependencies: {} },
    "version 1 is not supported: write it again with `npm install --lockfile-version 3`",
  ],
  [{}, "it has no packages"],
])("refuses %j", (lockfile, error) => {
  expect(() => parse(lockfile)).toThrow(error);
});
