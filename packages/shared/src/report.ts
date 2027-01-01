export const reportLimits = {
  /** Commits a base is looked for among. */
  ancestors: 200,
  projectLength: 100,
  storyErrorLength: 500,
} as const;

/** A story captured in a variant. */
export interface VisualSnapshot {
  storyId: string;
  variantKey: string;
  /** Hex SHA-256 of the png file. */
  hash: string;
  /** Never twice the same image in a row: its difference proves nothing. */
  isUnstable: boolean;
  title: string;
  name: string;
  /** Why the story failed to render or to play; absent when it did not. */
  error?: string;
}

/** A story whose rendering or `play` function threw, or never ended. */
export interface StoryFailure {
  storyId: string;
  title: string;
  name: string;
  variantKey: string;
  error: string;
}

export interface CommitInput {
  commit: string;
  branch: string;
  /** Absent outside a pull request. */
  pullRequest?: number;
  /** The commits a base may come from, the closest first, without `commit`. */
  ancestors: string[];
}

export interface VisualReportInput extends CommitInput {
  /** The part of the repository captured: a package of a monorepo. */
  project: string;
  snapshots: VisualSnapshot[];
  /** Of the stories without an image: played and not compared, or stuck. */
  failures: StoryFailure[];
}

/** Counts of a finished comparison, one per snapshot. */
export interface VisualSummary {
  /** Every status below but `removed`. */
  total: number;
  added: number;
  changed: number;
  removed: number;
  unchanged: number;
  unstable: number;
}

export type ReportState =
  | { status: "comparing" }
  | { status: "done"; summary: VisualSummary }
  | { status: "failed" }
  | { status: "receiving" };

export interface CreatedReport {
  reportId: string;
  /** The images to send before finishing the report. */
  missingHashes: string[];
}

export interface ReportView {
  reportId: string;
  state: ReportState;
  /** Where to review it. */
  url: string;
}

const projectRegex = /^[\w@][\w./@-]*$/;

export const isProjectName = (value: unknown): value is string =>
  typeof value === "string" &&
  value.length <= reportLimits.projectLength &&
  projectRegex.test(value);
