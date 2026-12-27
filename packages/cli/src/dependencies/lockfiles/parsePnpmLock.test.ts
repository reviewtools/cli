import { expect, test } from "vitest";
import { parsePnpmLock } from "./parsePnpmLock.ts";

/** Whether it is direct, or `dev`. */
type Asked = boolean | "dev";

const parse = (content: string): [string, string, Asked][] =>
  parsePnpmLock(content, () => []).map(({ name, version, isDirect, isDev }) => [
    name,
    version,
    isDev ? "dev" : isDirect,
  ]);

const v9 = `---
lockfileVersion: '9.0'

importers:

  .:
    packageManagerDependencies:
      pnpm:
        specifier: 12.31.0
        version: 12.31.0

packages:

  pnpm@12.31.0:
    resolution: {integrity: sha512-pnpm==}

---
lockfileVersion: '9.0'

settings:
  autoInstallPeers: true

overrides:
  left-pad: 1.3.0

importers:

  .:
    devDependencies:
      '@scope/ui':
        specifier: workspace:*
        version: link:packages/ui
      eslint:
        specifier: 10.17.0
        version: 10.17.0(jiti@2.7.0)(supports-color@8.1.1)

  packages/ui:
    dependencies:
      '@react-native/assets':
        specifier: ^0.81.0
        version: 0.81.5
      forked:
        specifier: github:owner/forked
        version: https://codeload.github.com/owner/forked/tar.gz/47ccb63c5b9b296b39188717b0efc4123a036d47
      old-react:
        specifier: npm:react@18.3.1
        version: react@18.3.1
      react-dom:
        specifier: 19.0.0
        version: 19.0.0(react@19.0.0)

packages:

  '@react-native/assets@0.81.5':
    resolution: {integrity: sha512-a==}
    engines: {node: '>= 20.19.4'}

  '@scope/local@file:packages/local':
    resolution: {directory: packages/local, type: directory}

  eslint@10.17.0:
    resolution: {integrity: sha512-b==}
    hasBin: true
    peerDependencies:
      jiti: '*'

  forked@https://codeload.github.com/owner/forked/tar.gz/47ccb63c5b9b296b39188717b0efc4123a036d47:
    resolution: {tarball: https://codeload.github.com/owner/forked/tar.gz/47ccb63c5b9b296b39188717b0efc4123a036d47}
    version: 1.0.0

  react-dom@19.0.0:
    resolution: {integrity: sha512-c==}
    peerDependencies:
      react: ^19.0.0

  react@18.3.1:
    resolution: {integrity: sha512-d==}

  react@19.0.0:
    resolution: {integrity: sha512-e==}

snapshots:

  eslint@10.17.0(jiti@2.7.0)(supports-color@8.1.1):
    dependencies:
      jiti: 2.7.0

  react-dom@19.0.0(react@19.0.0):
    dependencies:
      react: 19.0.0
`;

test("reads the packages of v9, without pnpm itself nor local ones", () => {
  expect(parse(v9)).toEqual([
    ["@react-native/assets", "0.81.5", true],
    ["eslint", "10.17.0", "dev"],
    [
      "forked",
      "https://codeload.github.com/owner/forked/tar.gz/47ccb63c5b9b296b39188717b0efc4123a036d47",
      true,
    ],
    ["react-dom", "19.0.0", true],
    ["react", "18.3.1", true],
    ["react", "19.0.0", false],
  ]);
});

test("reads v6, a package once whatever it is used with", () => {
  expect(
    parse(`lockfileVersion: '6.0'

dependencies:
  react-dom:
    specifier: 18.2.0
    version: 18.2.0(react@18.2.0)
  forked:
    specifier: github:owner/forked
    version: github.com/owner/forked/47ccb63

packages:

  /@babel/core@7.22.5:
    resolution: {integrity: sha512-a==}
    dependencies:
      debug: 4.3.4
    dev: true

  /react-dom@18.2.0(react@18.2.0):
    resolution: {integrity: sha512-b==}

  /react-dom@18.2.0(react@17.0.2):
    resolution: {integrity: sha512-b==}

  github.com/owner/forked/47ccb63:
    resolution: {tarball: https://codeload.github.com/owner/forked/tar.gz/47ccb63}
    name: forked
    version: 1.0.0

  file:packages/local:
    resolution: {directory: packages/local, type: directory}
    name: local
`),
  ).toEqual([
    ["@babel/core", "7.22.5", false],
    ["react-dom", "18.2.0", true],
    ["forked", "github.com/owner/forked/47ccb63", true],
  ]);
});

test("a package is for development when nothing else asks for it", () => {
  expect(
    parse(`lockfileVersion: '9.0'

importers:

  .:
    devDependencies:
      dependencies:
        specifier: 1.0.0
        version: 1.0.0
      react:
        specifier: 19.0.0
        version: 19.0.0

  packages/ui:
    optionalDependencies:
      react:
        specifier: 19.0.0
        version: 19.0.0

packages:

  dependencies@1.0.0:
    resolution: {integrity: sha512-a==}

  react@19.0.0:
    resolution: {integrity: sha512-b==}
`),
  ).toEqual([
    ["dependencies", "1.0.0", "dev"],
    ["react", "19.0.0", true],
  ]);
  expect(
    parse(`lockfileVersion: '6.0'

devDependencies:
  forked:
    specifier: github:owner/forked
    version: github.com/owner/forked/47ccb63

packages:

  github.com/owner/forked/47ccb63:
    resolution: {tarball: https://codeload.github.com/owner/forked/tar.gz/47ccb63}
    name: forked
    version: 1.0.0
    dev: true
`),
  ).toEqual([["forked", "github.com/owner/forked/47ccb63", "dev"]]);
});

test("a project may have no package", () => {
  expect(parse("lockfileVersion: '9.0'\n\nimporters:\n\n  .: {}\n")).toEqual(
    [],
  );
});

test.each([
  ["lockfileVersion: 5.4\n", "version 5 is not supported: 6 and 9 are"],
  ["<<<<<<< HEAD\n", "no lockfileVersion"],
  ["lockfileVersion: '9.0'\n\npackages:\n", "no package in its packages"],
])("refuses %j", (content, error) => {
  expect(() => parse(content)).toThrow(error);
});
