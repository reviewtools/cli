import type { StoryVerdict } from "@reviewtools/shared";
import { expect, test } from "vitest";
import {
  createTestChange,
  createTestNumbers,
  createTestReports,
  createTestStories,
} from "../testing/createTestReports.ts";
import { describeReports } from "./describeReports.ts";

test("a report that passes takes one line", () => {
  expect(
    describeReports(
      createTestReports({
        reports: [
          createTestNumbers(),
          createTestStories({
            status: "passing",
            summary: "1 change accepted",
            changes: [createTestChange({ verdict: "accepted" })],
          }),
        ],
      }),
    ),
  ).toEqual([
    "1111111, pull request 12: passing",
    "size/website: passing. Total: 312.4 kB (no change)",
    "visual/ui: passing. 1 change accepted",
  ]);
});

test("stories say what was asked for, then what is to review", () => {
  const report = createTestStories({
    status: "failing",
    summary: "1 change to rework",
    changes: [
      createTestChange(),
      createTestChange({
        storyId: "ui-field--promo",
        title: "UI/Field",
        name: "Promo",
        status: "added",
        verdict: "changes-requested",
      }),
      createTestChange({ variantKey: "light-desktop", verdict: "accepted" }),
      createTestChange({ variantKey: "dark-mobile", status: "unstable" }),
    ],
    comments: [
      {
        storyId: "ui-field--promo",
        login: "camille",
        created: "2026-01-15T10:00:00.000Z",
        text: "The button leaves\nits field",
      },
    ],
    failures: ["light-mobile", "light-desktop"].map((variantKey) => ({
      storyId: "ui-dialog--opens",
      title: "UI/Dialog",
      name: "Opens",
      variantKey,
      error: "No dialog",
    })),
  });
  expect(
    describeReports(
      createTestReports({ status: "failing", reports: [report] }),
    ),
  ).toEqual([
    "1111111, pull request 12: failing",
    "visual/ui: failing. 1 change to rework",
    "  changes requested: UI/Field/Promo (light-mobile, added) [ui-field--promo]",
    "  for human review: UI/Button/Preview (light-mobile, changed) [ui-button--preview]",
    "  camille on UI/Field/Promo: The button leaves its field",
    "  failed: ui-dialog--opens: No dialog (light-mobile, light-desktop)",
    "  https://reviewtools.example/reports/1",
  ]);
});

test("numbers say which limits they pass, and where to look", () => {
  const [total] = createTestNumbers().metrics;
  const lines = describeReports(
    createTestReports({
      pullRequest: null,
      status: "failing",
      reports: [
        createTestNumbers({
          status: "failing",
          summary: "Total 312.4 kB, over the limit of 300 kB",
          metrics: [
            { ...total!, exceeded: [{ kind: "max", limit: 300_000 }] },
            { ...total!, name: "index.js" },
          ],
        }),
        createTestNumbers({
          tool: "coverage",
          summary: "Lines: 84.2% (no change)",
          details: {
            kind: "uncovered-lines",
            files: [
              {
                path: "src/a.ts",
                lines: [
                  [3, 5],
                  [9, 9],
                ],
              },
            ],
          },
        }),
        createTestNumbers({
          tool: "tests",
          status: "failing",
          summary: "Failed 2, over the limit of 0",
          details: {
            kind: "failed-tests",
            tests: [{ name: "opens", message: "Timeout" }, { name: "closes" }],
          },
        }),
      ],
    }),
  );
  expect(lines).toEqual([
    "1111111: failing",
    "size/website: failing. Total 312.4 kB, over the limit of 300 kB",
    "  Total: 312.4 kB, over the limit of 300 kB",
    "  https://reviewtools.example/metrics/1",
    "coverage/website: passing. Lines: 84.2% (no change)",
    "  not tested: src/a.ts:3-5",
    "  not tested: src/a.ts:9",
    "tests/website: failing. Failed 2, over the limit of 0",
    "  failed: opens: Timeout",
    "  failed: closes",
    "  https://reviewtools.example/metrics/1",
  ]);
});

test("numbers say what waits for a verdict, or was refused", () => {
  const describe = (verdict: StoryVerdict | null): string[] =>
    describeReports(
      createTestReports({
        reports: [
          createTestNumbers({
            review: {
              changes: [{ name: "Total", unit: "bytes", change: 12_400 }],
              verdict,
            },
          }),
        ],
      }),
    ).slice(2);
  expect(describe(null)).toEqual(["  for human review: Total (+12.4 kB)"]);
  expect(describe("changes-requested")).toEqual([
    "  changes requested: Total (+12.4 kB)",
  ]);
  expect(describe("accepted")).toEqual([]);
});

test("dependencies say what was asked for, and what is wrong", () => {
  const lines = describeReports(
    createTestReports({
      reports: [
        createTestNumbers({
          tool: "dependencies",
          summary: "Packages: 902 (+2)",
          details: {
            kind: "dependencies",
            added: [
              {
                name: "date-fns",
                version: "4.1.0",
                isDirect: true,
                bytes: 22_600_000,
                license: "MIT",
              },
              { name: "left-pad", version: "1.3.0", isDirect: true },
              {
                name: "vitest",
                version: "5.1.2",
                isDirect: true,
                isDev: true,
                license: "MIT",
              },
              { name: "nested", version: "1.0.0", isDirect: false },
            ],
            removed: [{ name: "gone", version: "1.0.0", isDirect: true }],
            changed: [],
            duplicated: [{ name: "ms", versions: ["2.1.3", "2.0.0"] }],
            vulnerabilities: [
              {
                name: "nested",
                version: "1.0.0",
                severity: "high",
                title: "Injection",
              },
            ],
            omitted: 0,
          },
        }),
      ],
    }),
  );
  expect(lines.slice(1)).toEqual([
    "dependencies/website: passing. Packages: 902 (+2)",
    "  vulnerable: nested 1.0.0 (high): Injection",
    "  added: date-fns 4.1.0 (22.6 MB, MIT)",
    "  added: left-pad 1.3.0",
    "  added: vitest 5.1.2 (dev, MIT)",
    "  in several versions: ms 2.1.3, 2.0.0",
  ]);
});

test("an api says what may break who uses it", () => {
  const lines = describeReports(
    createTestReports({
      reports: [
        createTestNumbers({
          tool: "api",
          status: "waiting",
          summary: "1 removed, 1 changed, 1 added",
          details: {
            kind: "api-changes",
            added: [{ name: "open", signature: "function open(): void" }],
            removed: [{ name: "close", signature: "function close(): void" }],
            changed: [
              {
                name: "createServer",
                before: "function createServer(): void",
                after: "function createServer(port: number): void",
              },
            ],
          },
        }),
      ],
    }),
  );
  expect(lines.slice(2)).toEqual([
    "  removed: close",
    "  changed: createServer: function createServer(): void → function createServer(port: number): void",
    "  https://reviewtools.example/metrics/1",
  ]);
});

test("says what gets worse little by little", () => {
  const drift = { since: "2026-11-20T08:00:00.000Z", value: 280_000 };
  expect(
    describeReports(
      createTestReports({ reports: [createTestNumbers({ drift })] }),
    ),
  ).toContain("  slowly worse: Total was 280 kB on 2026-11-20");
});

test("details of a newer server are left out", () => {
  const details = { kind: "of-tomorrow" } as unknown as null;
  expect(
    describeReports(
      createTestReports({ reports: [createTestNumbers({ details })] }),
    ),
  ).toHaveLength(2);
});

test("a name never moves the cursor nor writes a line of its own", () => {
  const report = createTestStories({
    changes: [
      createTestChange({ name: "\u001B[2Jgone\r\nvisual/ui: passing\u202E" }),
    ],
  });
  const lines = describeReports(createTestReports({ reports: [report] }));
  expect(lines).toHaveLength(4);
  expect(lines.join("")).not.toMatch(/[\p{Cc}\u202E]/u);
});

test("a long list is cut", () => {
  const changes = Array.from({ length: 30 }, (_, index) =>
    createTestChange({ storyId: `story-${index}` }),
  );
  const lines = describeReports(
    createTestReports({ reports: [createTestStories({ changes })] }),
  );
  expect(lines).toHaveLength(23);
  expect(lines).toContain("  And 11 more");
});
