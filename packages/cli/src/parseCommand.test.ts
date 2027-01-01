import { expect, test } from "vitest";
import { parseCommand, usage } from "./parseCommand.ts";

const url = "http://localhost:8081/storybook";
const source = { kind: "react-native", url };

test("visual compares with main by default", () => {
  expect(
    parseCommand(["visual", "--react-native-url", url, "--project", "ui"]),
  ).toEqual({
    ok: true,
    command: {
      name: "visual",
      source,
      modes: ["light"],
      project: "ui",
      baseBranch: "main",
      capturesOnly: false,
    },
  });
});

test("visual can leave out the stories that are never compared", () => {
  expect(
    parseCommand([
      "visual",
      "--react-native-url",
      url,
      "--project",
      "ui",
      "--captures-only",
    ]),
  ).toMatchObject({ ok: true, command: { capturesOnly: true } });
});

test.each([
  [
    ["visual", "--react-native-url", url],
    "--project must be a name, as ui or @scope/ui",
  ],
  [[], "Unknown command"],
  [["unknown"], "Unknown command"],
  [
    ["visual", "--project", "ui"],
    "Give either --storybook-dir or --react-native-url",
  ],
  [
    [
      "visual",
      "--project",
      "ui",
      "--react-native-url",
      url,
      "--storybook-dir",
      "static",
    ],
    "Give either --storybook-dir or --react-native-url",
  ],
  [
    [
      "visual",
      "--project",
      "ui",
      "--react-native-url",
      url,
      "--dark-globals",
      "a:b",
    ],
    "--dark-globals goes with --storybook-dir",
  ],
  [
    ["visual", "--project", "ui", "--react-native-url", "file:///etc"],
    "--react-native-url must be an http(s) url",
  ],
  [
    [
      "visual",
      "--project",
      "ui",
      "--react-native-url",
      url,
      "--modes",
      "light,sepia",
    ],
    "--modes must be light, dark or light,dark",
  ],
  [["size", "--project", "ui"], "Give at least one path or glob"],
  [
    ["size", "--project", "ui", "--max", "1KiB", "dist"],
    "--max must be a size, as 300kB, 1.5MB or 500",
  ],
  [
    ["size", "--project", "ui", "--name", "Bundle", "dist"],
    "--name goes with --total",
  ],
  [
    ["size", "--project", "ui", "--compression", "zstd", "dist"],
    "--compression must be one of gzip, brotli, none",
  ],
  [["coverage", "lcov.info"], "--project must be a name, as ui or @scope/ui"],
  [
    ["coverage", "--project", "ui", "--min", "101", "lcov.info"],
    "--min must be a number from 0 to 100",
  ],
  [
    ["dependencies", "--project", "ui", "--max-packages", "1.5"],
    "--max-packages must be a whole number, zero or more",
  ],
  [["api", "--project", "ui"], "Give at least one path or glob"],
  [
    ["api", "--project", "ui", "src/index.ts"],
    "src/index.ts is not a declaration file: give those of the build, as dist/index.d.ts",
  ],
  [["tests", "--project", "ui"], "Give at least one path or glob"],
  [
    ["metrics", "--project", "ui", "--name", "Routes"],
    "Give either --file, or --name and --value",
  ],
  [
    ["metrics", "--project", "ui", "--name", "Routes", "--value", "many"],
    "--value must be a number, zero or more",
  ],
  [
    ["metrics", "--project", "ui", "--file", "metrics.json", "--max", "1"],
    "--max does not go with --file",
  ],
  [
    ["comment", "--key", "a b", "--body", "Ready"],
    '--key must have 1 to 50 letters, digits, ".", "_" or "-"',
  ],
  [["comment", "--key", "a"], "Give either --body or --file"],
  [
    ["comment", "--key", "a", "--body", "Ready", "--pull-request", "0"],
    "--pull-request must be the number of a pull request",
  ],
  [
    ["status", "--commit", "main"],
    "--commit must be a commit, as 7 to 40 hex digits",
  ],
  [["status", "--images", ""], "--images must be a directory"],
  [
    ["status", "--tool", "stories"],
    "--tool must be one of visual, api, coverage, dependencies, metrics, size, tests",
  ],
  [["status", "--project", "a b"], "--project must be the name of a project"],
  [
    ["status", "--tool", "api", "--story", "a"],
    "--story goes with the tool visual",
  ],
])("refuses %j", (args, error) => {
  expect(parseCommand(args)).toMatchObject({ ok: false, error });
});

test.each([
  ["size", "dist"],
  ["coverage", "lcov.info"],
  ["metrics", "--name", "Routes", "--value", "1"],
])("%s asks for a review, unless told not to", (name, ...rest) => {
  const args = [name, "--project", "ui", ...rest];
  expect(parseCommand(args)).toMatchObject({ command: { skipsReview: false } });
  expect(parseCommand([...args, "--no-review"])).toMatchObject({
    command: { skipsReview: true },
  });
});

test("reads a built storybook, and how its stories turn dark", () => {
  expect(
    parseCommand([
      "visual",
      "--project",
      "ui",
      "--storybook-dir",
      "storybook-static",
      "--dark-globals",
      "mode:dark",
    ]),
  ).toMatchObject({
    command: {
      source: {
        kind: "web",
        directory: "storybook-static",
        darkGlobals: "mode:dark",
      },
    },
  });
});

test.each([
  ["dark", ["dark"]],
  ["dark, light", ["light", "dark"]],
])("captures the modes %s", (modes, expected) => {
  expect(
    parseCommand([
      "visual",
      "--project",
      "ui",
      "--react-native-url",
      url,
      "--modes",
      modes,
    ]),
  ).toMatchObject({ command: { modes: expected } });
});

test("installs the browser, and what Linux lacks when asked to", () => {
  expect(parseCommand(["install-browser"])).toEqual({
    ok: true,
    command: { name: "install-browser", withDeps: false },
  });
  expect(parseCommand(["install-browser", "--with-deps"])).toMatchObject({
    command: { withDeps: true },
  });
});

test.each(["--version", "-v"])("%s asks for the version", (name) => {
  expect(parseCommand([name])).toEqual({
    ok: true,
    command: { name: "version" },
  });
});

test.each(["help", "--help", "-h"])("%s shows the usage", (name) => {
  expect(parseCommand([name])).toEqual({
    ok: true,
    command: { name: "help", usage },
  });
});

test.each([
  "visual",
  "size",
  "dependencies",
  "api",
  "coverage",
  "tests",
  "metrics",
  "comment",
  "status",
  "install-browser",
])("%s has a help of its own, shown with its errors too", (name) => {
  const start: unknown = expect.stringMatching(
    new RegExp(`^Usage: reviewtools ${name} `),
  );
  expect(usage).toContain(`\n  ${name} `);
  expect(parseCommand([name, "--help"])).toEqual({
    ok: true,
    command: { name: "help", usage: start },
  });
  expect(parseCommand([name, "--nope"])).toMatchObject({
    ok: false,
    usage: start,
  });
});

test("size measures with gzip by default", () => {
  expect(
    parseCommand(["size", "--project", "ui", "--max", "300kB", "a", "b"]),
  ).toEqual({
    ok: true,
    command: {
      name: "size",
      project: "ui",
      baseBranch: "main",
      skipsReview: false,
      patterns: ["a", "b"],
      compression: "gzip",
      isTotalOnly: false,
      totalName: "Total",
      hasModules: false,
      limits: { max: 300_000 },
    },
  });
});

test("the total alone may have a name", () => {
  expect(
    parseCommand([
      "size",
      "--project",
      "app",
      "--total",
      "--name",
      "node_modules",
      "--compression",
      "none",
      "node_modules",
    ]),
  ).toMatchObject({
    command: {
      isTotalOnly: true,
      totalName: "node_modules",
      compression: "none",
      patterns: ["node_modules"],
    },
  });
});

test("size looks into a bundle when asked to", () => {
  expect(
    parseCommand(["size", "--project", "ui", "--modules", "dist"]),
  ).toMatchObject({ command: { hasModules: true } });
});

test("coverage has limits on the lines, and on the changed ones", () => {
  expect(
    parseCommand([
      "coverage",
      "--project",
      "api",
      "--min=80",
      "--max-decrease=0.5",
      "--min-changed=90",
      "lcov.info",
    ]),
  ).toMatchObject({
    command: {
      limits: {
        lines: { min: 80, maxDecrease: 0.5 },
        changedLines: { min: 90 },
      },
    },
  });
});

test("dependencies asks npm for nothing by default", () => {
  expect(parseCommand(["dependencies", "--project", "app"])).toEqual({
    ok: true,
    command: {
      name: "dependencies",
      project: "app",
      baseBranch: "main",
      pullRequest: undefined,
      lockfile: undefined,
      isAudited: false,
      maxPackages: undefined,
      maxDuplicates: undefined,
    },
  });
  expect(
    parseCommand([
      "dependencies",
      "--project",
      "app",
      "--lockfile",
      "app/yarn.lock",
      "--audit",
      "--max-packages=900",
      "--max-duplicates=0",
    ]),
  ).toMatchObject({
    command: {
      lockfile: "app/yarn.lock",
      isAudited: true,
      maxPackages: 900,
      maxDuplicates: 0,
    },
  });
});

test("a metric is a neutral count by default", () => {
  expect(
    parseCommand([
      "metrics",
      "--project",
      "app",
      "--name",
      "Routes",
      "--value",
      "12",
      "--max-increase",
      "3",
    ]),
  ).toEqual({
    ok: true,
    command: {
      name: "metrics",
      project: "app",
      baseBranch: "main",
      skipsReview: false,
      source: {
        kind: "metric",
        metric: {
          name: "Routes",
          value: 12,
          unit: "count",
          better: "neutral",
          limits: { maxIncrease: 3 },
        },
      },
    },
  });
});

test("a comment is read from the standard input with -", () => {
  expect(
    parseCommand([
      "comment",
      "--key",
      "preview",
      "--pull-request",
      "12",
      "--file",
      "-",
    ]),
  ).toEqual({
    ok: true,
    command: {
      name: "comment",
      key: "preview",
      title: undefined,
      pullRequest: 12,
      source: { kind: "stdin" },
    },
  });
});

test("status reads the current commit by default, as text", () => {
  expect(parseCommand(["status"])).toEqual({
    ok: true,
    command: {
      name: "status",
      commit: undefined,
      isWaiting: false,
      isJson: false,
      imagesDirectory: undefined,
      selection: { tool: undefined, project: undefined, stories: [] },
    },
  });
  expect(
    parseCommand([
      "status",
      "--commit",
      "3fa9c1d",
      "--wait",
      "--json",
      "--images",
      ".reviewtools",
    ]),
  ).toMatchObject({
    command: {
      commit: "3fa9c1d",
      isWaiting: true,
      isJson: true,
      imagesDirectory: ".reviewtools",
    },
  });
});

test("refuses an unknown option", () => {
  expect(parseCommand(["visual", "--nope"])).toMatchObject({
    ok: false,
  });
});
