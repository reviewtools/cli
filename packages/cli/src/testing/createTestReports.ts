import type {
  CommitReports,
  NumbersReport,
  StoriesReport,
  StoryChange,
} from "@reviewtools/shared";

/** A story whose pixels changed, that nobody reviewed yet. */
export const createTestChange = (
  overrides: Partial<StoryChange> = {},
): StoryChange => ({
  storyId: "ui-button--preview",
  title: "UI/Button",
  name: "Preview",
  variantKey: "light-mobile",
  status: "changed",
  baseHash: "a".repeat(64),
  headHash: "b".repeat(64),
  hasDiff: true,
  verdict: null,
  ...overrides,
});

export const createTestStories = (
  overrides: Partial<StoriesReport> = {},
): StoriesReport => ({
  tool: "visual",
  project: "ui",
  status: "waiting",
  summary: "1 change for human review",
  url: "https://reviewtools.example/reports/1",
  changes: [createTestChange()],
  failures: [],
  comments: [],
  ...overrides,
});

export const createTestNumbers = (
  overrides: Partial<NumbersReport> = {},
): NumbersReport => ({
  tool: "size",
  project: "website",
  status: "passing",
  summary: "Total: 312.4 kB (no change)",
  url: "https://reviewtools.example/metrics/1",
  metrics: [
    {
      name: "Total",
      value: 312_400,
      unit: "bytes",
      better: "lower",
      base: 312_400,
      exceeded: [],
    },
  ],
  removed: [],
  details: null,
  drift: null,
  review: null,
  ...overrides,
});

export const createTestReports = (
  overrides: Partial<CommitReports> = {},
): CommitReports => ({
  commit: "1".repeat(40),
  pullRequest: 12,
  status: "passing",
  reports: [createTestNumbers()],
  ...overrides,
});
